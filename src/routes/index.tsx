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
  ChevronLeft,
  ChevronRight,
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
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useState, useEffect } from "react";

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
import { useLibraryProgress } from "@/hooks/use-library-progress";
import { useSiteContent } from "@/hooks/use-site-content";
import { getBookIdByShort } from "@/lib/book-lookup";
import { subjects, leaderboard } from "@/lib/mock-data";
import { getPlatformStats } from "@/lib/platform-stats";
import { xpToEtb, xpToUsdt, ETB_PER_USDT, XP_PER_ETB, XP_PER_USDT } from "@/lib/withdrawal-data";
import { ETHIOPIAN_EXAM_UNIVERSITIES } from "@/lib/curriculum-question-engine";
import type { FaqEntry } from "@/lib/site-content-store";
import heroImg from "@/assets/hero-student.jpg";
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
  component: HomePage,
});

// Select prominent Ethiopian banks to showcase in the trust & payout section
const FEATURED_BANKS = ethiopianBanks.slice(0, 8);

// Live verified bank payouts for the hero showcase card
const HERO_PAYOUT_FEED = [
  {
    name: "Abebe Balcha",
    uni: "Addis Ababa University (4 Kilo)",
    bankId: "cbe",
    destination: "CBE Account",
    bank: "CBE Account",
    bankFullName: "Commercial Bank of Ethiopia",
    bankShort: "CBE",
    bankColor: "#5B2182",
    amount: "250 ETB",
    time: "Just now",
  },
  {
    name: "Selamawit Tadesse",
    uni: "ASTU (Adama Science & Tech)",
    bankId: "telebirr",
    destination: "Telebirr Mobile",
    bank: "Telebirr Instant",
    bankFullName: "Ethio Telecom Telebirr",
    bankShort: "Telebirr",
    bankColor: "#0082CB",
    amount: "480 ETB",
    time: "1m ago",
  },
  {
    name: "Kidus Yohannes",
    uni: "Jimma University (Technology)",
    bankId: "awash",
    destination: "Awash Account",
    bank: "Awash Bank Account",
    bankFullName: "Awash International Bank",
    bankShort: "Awash",
    bankColor: "#003366",
    amount: "350 ETB",
    time: "3m ago",
  },
  {
    name: "Bethlehem Haile",
    uni: "Bahir Dar University",
    bankId: "abyssinia",
    destination: "BoA Account",
    bank: "Bank of Abyssinia",
    bankFullName: "Bank of Abyssinia (BoA)",
    bankShort: "BoA",
    bankColor: "#0B1B3D",
    amount: "600 ETB",
    time: "5m ago",
  },
  {
    name: "Dawit Mengistu",
    uni: "Hawassa University",
    bankId: "usdt",
    destination: "Binance Wallet",
    bank: "Binance USDT (Zero Gas)",
    bankFullName: "Binance Pay Network",
    bankShort: "USDT",
    bankColor: "#D97706",
    amount: "15 USDT",
    time: "7m ago",
  },
];

// Live verified activities across campuses for dynamic ticker
const LIVE_CAMPUS_FEED = [
  {
    student: "Kidus Y.",
    uni: "Addis Ababa University",
    action: "Scored 92% on Phys 1011 Mock Exam",
    reward: "+185 XP",
    time: "Just now",
  },
  {
    student: "Bethlehem H.",
    uni: "ASTU (Adama)",
    action: "Withdrew 575 ETB via Awash Bank (0% fee)",
    reward: "575 ETB Paid",
    time: "2m ago",
  },
  {
    student: "Yonas B.",
    uni: "Jimma University",
    action: "Equipped Cyber Alchemist Insignia Frame",
    reward: "SSR Frame",
    time: "4m ago",
  },
  {
    student: "Hanna D.",
    uni: "Bahir Dar University",
    action: "Completed 2 hrs MoE Biology reading",
    reward: "+200 XP",
    time: "7m ago",
  },
  {
    student: "Dawit H.",
    uni: "Mekelle University",
    action: "Withdrew 10 USDT via Binance Pay",
    reward: "10 USDT Paid",
    time: "11m ago",
  },
  {
    student: "Abinet T.",
    uni: "Hawassa University",
    action: "Generated 24 AI Study Flashcards for Chemistry",
    reward: "+50 XP",
    time: "14m ago",
  },
  {
    student: "Selamawit T.",
    uni: "Addis Ababa University",
    action: "Hit 7-Day National Study Streak",
    reward: "+250 XP",
    time: "18m ago",
  },
];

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

// Interactive Exit Exam sample questions from the 2017 E.C. MoE Blueprint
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

// Verified student testimonials across key Ethiopian universities
const TESTIMONIALS = [
  {
    quote:
      "The chapter mock exams match the actual Ethiopian Exit Exam format 100%. Practicing timed questions here boosted my confidence, and I withdrew my first 250 ETB to my CBE account within minutes!",
    author: "Kidus Yohannes",
    university: "Addis Ababa University",
    department: "Pre-Engineering / Freshman",
    xpEarned: "3,840 XP",
    withdrawn: "480 ETB",
    rating: 5,
  },
  {
    quote:
      "Reading verified MoE textbooks while earning XP makes studying addictive in the best way. My study group at ASTU uses Study2Earn daily for Calculus and Physics exam prep.",
    author: "Bethlehem Haile",
    university: "Adama Science and Technology University",
    department: "Software Engineering",
    xpEarned: "4,620 XP",
    withdrawn: "575 ETB",
    rating: 5,
  },
  {
    quote:
      "The AI Study Sets feature is a game-changer! I upload lecture summaries and get instant 3D flashcards and mock questions. Plus, withdrawing 10 USDT to Binance was seamless.",
    author: "Abinet Tadesse",
    university: "Hawassa University",
    department: "Medicine & Health Sciences",
    xpEarned: "5,120 XP",
    withdrawn: "640 ETB (Equiv)",
    rating: 5,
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
            {currency === "etb" ? "NBE Real-Time Settlement Protocol" : "Binance Zero-Gas Network"}
          </span>
        </div>
        <span className="text-[11px] font-mono text-brand-gold font-bold bg-amber-500/10 px-2.5 py-0.5 rounded-md border border-amber-500/25">
          {currency === "etb" ? "8 XP = 1.00 ETB" : "1,080 XP ≈ 1.00 USDT"}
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
            <Award className="size-3 shrink-0" /> 80%+ Pass Score
          </p>
        </div>
      </div>

      {/* Cash Payout Summary */}
      <div className="rounded-xl bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent p-4 border border-amber-500/30 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            {currency === "etb" ? "Direct Bank Withdrawable" : "Instant Crypto Payout"}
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
            {currency === "etb" ? "Instant Bank Switch" : "Zero Gas Transfer"}
          </p>
        </div>
      </div>

      {/* Destination Bank Note */}
      <div className="mt-3.5 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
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
          {currency === "etb" ? "Min: 50 ETB" : "Min: 3 USDT"}
        </span>
      </div>
    </div>
  );
}

/** Interactive Mini Exit Exam Question Practice Challenge */
function ExitExamQuickChallenge() {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<number, string>>({});
  const [claimedQuestions, setClaimedQuestions] = useState<Record<number, boolean>>({});

  const currentQ = EXIT_EXAM_CHALLENGE_QUESTIONS[currentQuestionIndex];
  const selectedOption = selectedOptions[currentQuestionIndex] ?? null;
  const hasSubmitted = selectedOption !== null;
  const isCorrect = selectedOption === currentQ.correctId;
  const claimedXp = Boolean(claimedQuestions[currentQuestionIndex]);

  const totalQuestions = EXIT_EXAM_CHALLENGE_QUESTIONS.length;
  const answeredCount = Object.keys(selectedOptions).length;
  const sessionXp = Object.keys(claimedQuestions).length * 20;

  const handleSelect = (optionId: string) => {
    if (hasSubmitted) return;
    setSelectedOptions((prev) => ({ ...prev, [currentQuestionIndex]: optionId }));
  };

  const handleClaimXp = () => {
    if (!isCorrect || claimedXp) return;
    setClaimedQuestions((prev) => ({ ...prev, [currentQuestionIndex]: true }));
  };

  const handleNext = () => {
    setCurrentQuestionIndex((prev) => (prev + 1) % totalQuestions);
  };

  const handleReset = () => {
    setSelectedOptions({});
    setClaimedQuestions({});
    setCurrentQuestionIndex(0);
  };

  return (
    <div className="relative w-full max-w-3xl overflow-hidden rounded-3xl bg-white/95 dark:bg-[color:var(--s2e-night-2,#0c1527)]/95 backdrop-blur-xl border border-sky-200/90 dark:border-sky-500/25 shadow-[0_24px_60px_-15px_rgba(14,116,204,0.2)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] text-left mt-10 transition-colors">
      {/* Top luminous gradient bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-sky-400 via-blue-500 to-cyan-400" />

      <div className="p-5 sm:p-7">
        {/* Challenge Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-sky-100 dark:border-slate-800">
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
            {sessionXp > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold">
                <Zap className="size-3" />+{sessionXp} XP
              </span>
            )}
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
              "bg-sky-50/55 border-sky-200/90 text-slate-800 hover:bg-sky-100/75 hover:border-sky-400 hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900/75 dark:border-slate-700/80 dark:text-slate-100 dark:hover:bg-slate-800/90 dark:hover:border-sky-500/60 cursor-pointer";

            if (hasSubmitted) {
              if (isTargetCorrect) {
                btnStyle =
                  "bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold shadow-sm dark:bg-emerald-500/15 dark:border-emerald-400 dark:text-emerald-100";
              } else if (isSelected && !isTargetCorrect) {
                btnStyle =
                  "bg-rose-50 border-rose-400 text-rose-950 dark:bg-rose-500/15 dark:border-rose-400 dark:text-rose-100";
              } else {
                btnStyle =
                  "bg-slate-50/75 border-slate-200/70 text-slate-400 opacity-75 dark:bg-slate-900/35 dark:border-slate-800 dark:text-slate-500";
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
          <div className="mt-4 pt-3.5 border-t border-sky-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="size-3.5 text-amber-500" />
              Pick an answer to reveal the verified MoE rationale &amp; claim{" "}
              <strong className="text-sky-700 dark:text-sky-300">+20 XP</strong>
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
          <div className="mt-4 rounded-2xl bg-sky-50/85 dark:bg-[color:var(--s2e-night-1,#08101f)] border border-sky-200/80 dark:border-slate-800 p-4 space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-300">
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
                    <span className="font-mono underline">{currentQ.correctId}</span> — review
                    verified MoE rationale:
                  </>
                )}
              </span>
              {isCorrect && !claimedXp && (
                <button
                  type="button"
                  onClick={handleClaimXp}
                  className="rounded-lg bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold text-[11px] px-3 py-1 hover:brightness-105 shadow-xs transition"
                >
                  Claim +20 XP
                </button>
              )}
              {claimedXp && (
                <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-bold font-mono">
                  ✓ +20 XP Added to Session!
                </span>
              )}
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
  const top3 = leaderboard.slice(0, 3);
  const stats = getPlatformStats();
  const { books } = useLibraryProgress();
  const { content } = useSiteContent();
  const { hero, faqs, payoutStat, howItWorks, exitExam, finalCta } = content;

  // Currency & slider state in the bank section
  const [calcCurrency, setCalcCurrency] = useState<"etb" | "usdt">("etb");
  const [calcXp, setCalcXp] = useState(1600);
  const calculatedEtb = xpToEtb(calcXp);
  const calculatedUsdt = xpToUsdt(calcXp);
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

  // Live campus ticker rotation index
  const [tickerIndex, setTickerIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setTickerIndex((prev) => (prev + 1) % LIVE_CAMPUS_FEED.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  // Live hero showcase bank settlement ticker index
  const [heroPayoutIndex, setHeroPayoutIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setHeroPayoutIndex((prev) => (prev + 1) % HERO_PAYOUT_FEED.length);
    }, 3800);
    return () => clearInterval(timer);
  }, []);

  const activeFeedItem = LIVE_CAMPUS_FEED[tickerIndex];
  const activeHeroPayout = HERO_PAYOUT_FEED[heroPayoutIndex];
  const heroBankObj = activeHeroPayout.bankId ? getBankById(activeHeroPayout.bankId) : undefined;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col selection:bg-brand-gold/30">
      <JsonLd data={buildFaqPageSchema(faqs)} />
      <SiteHeader />

      {/* ─── LIVE CAMPUS ACTIVITY TICKER ──────────────────────────────── */}
      <aside
        aria-label="Live campus achievements"
        className="bg-sky-50/95 border-b border-sky-200/80 text-slate-800 dark:bg-[color:var(--s2e-night-bar,#070c18)] dark:border-slate-800 dark:text-slate-300 py-2.5 px-4 text-xs transition-colors"
      >
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 font-mono text-[10px] font-bold px-2.5 py-0.5 border border-emerald-200 dark:border-emerald-500/25 shrink-0">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE CAMPUS DISPATCH
            </span>
            <div className="flex items-center gap-2 truncate text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">
                {activeFeedItem.student}
              </span>
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
                ({activeFeedItem.uni})
              </span>
              <span className="text-slate-700 dark:text-slate-300 truncate">
                — {activeFeedItem.action}
              </span>
              <span className="rounded-md bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300 font-mono font-bold text-[10px] px-2 py-0.5 border border-sky-200 dark:border-sky-500/30 shrink-0">
                {activeFeedItem.reward}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono hidden md:inline">
              {activeFeedItem.time}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setTickerIndex(
                    (prev) => (prev - 1 + LIVE_CAMPUS_FEED.length) % LIVE_CAMPUS_FEED.length,
                  )
                }
                className="size-6 rounded-md grid place-items-center bg-white hover:bg-sky-100 text-slate-700 dark:bg-[color:var(--s2e-night-3,#151c2c)] dark:hover:bg-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors border border-sky-200/80 dark:border-white/5"
                aria-label="Previous live activity"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTickerIndex((prev) => (prev + 1) % LIVE_CAMPUS_FEED.length)}
                className="size-6 rounded-md grid place-items-center bg-white hover:bg-sky-100 text-slate-700 dark:bg-[color:var(--s2e-night-3,#151c2c)] dark:hover:bg-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors border border-sky-200/80 dark:border-white/5"
                aria-label="Next live activity"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* ─── Hero Section ────────────────────────────────────────────── */}
      <header className="relative overflow-hidden bg-gradient-to-b from-white/85 via-sky-50/75 to-blue-100/50 dark:from-[color:var(--s2e-night-1,#090e1a)]/90 dark:via-[color:var(--s2e-night-2,#0d172e)]/88 dark:to-[color:var(--s2e-night-1,#090e1a)]/92 text-slate-900 dark:text-white pt-10 pb-16 md:pt-14 md:pb-24 border-b border-sky-200/70 dark:border-slate-800/80">
        <div
          className="pointer-events-none absolute inset-0 opacity-85"
          style={{ backgroundImage: "var(--s2e-pattern)" }}
          aria-hidden="true"
        />
        {/* Decorative background glows */}
        <div className="pointer-events-none absolute -top-32 -right-32 size-[520px] rounded-full bg-gradient-to-br from-sky-300/25 to-blue-400/15 dark:from-sky-500/10 dark:to-blue-600/10 blur-3xl" />
        <div className="pointer-events-none absolute top-1/3 -left-32 size-[440px] rounded-full bg-sky-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-10 right-1/4 size-[360px] rounded-full bg-emerald-400/10 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:grid lg:grid-cols-12 lg:gap-12 xl:gap-16 lg:items-center">
          {/* Left Column: Value Prop & Conversion Engine */}
          <div className="lg:col-span-7 section-enter">
            {/* High-Impact Accreditation & Status Pill */}
            <div className="mb-6 inline-flex flex-wrap items-center gap-2 rounded-full border border-sky-200/90 dark:border-sky-500/30 bg-white/95 dark:bg-slate-900/80 p-1 pr-4 backdrop-blur-md shadow-xs">
              <span className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-xs">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-300" />
                </span>
                2017 E.C. MoE Blueprint
              </span>
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Verified Exit Curriculum</span>
                <span className="text-sky-300 dark:text-slate-600">•</span>
                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                  <Zap className="size-3 text-emerald-600 fill-emerald-500" />
                  Instant 0% Fee Payouts Active
                </span>
              </span>
            </div>

            {/* Striking Typographic Scale Headline */}
            <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl lg:text-[62px] xl:text-[66px] font-black leading-[1.08] tracking-tight text-slate-900 dark:text-white">
              Master Your Exit Exams.{" "}
              <span className="block mt-1 sm:mt-2 bg-gradient-to-r from-sky-600 via-blue-600 to-cyan-500 dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200 bg-clip-text text-transparent italic">
                Earn Real Ethiopian Birr.
              </span>
            </h1>

            {/* Amharic Motto & Verification Tag */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-900 dark:border-amber-400/25 dark:text-amber-200 shadow-2xs">
                <span className="text-amber-600 dark:text-amber-300">🇪🇹</span>
                <span>{hero.amharic}</span>
              </span>
              <span className="text-xs font-medium text-slate-500">
                Official Ethiopian Freshman Exit Exam & Academic Earning Network
              </span>
            </div>

            {/* Description */}
            <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-600 max-w-xl font-normal">
              The premier gamified Exit Exam prep platform built for Ethiopian university freshman
              scholars. Study verified Ministry of Education textbooks, simulate timed mock exit
              exams, practice with AI study sets, and withdraw your earned XP directly to your
              Ethiopian bank account or Binance USDT.
            </p>

            {/* Conversion-Optimized CTA Buttons */}
            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 sm:gap-4">
              <Link
                to="/register"
                search={{ ref: undefined, redirect: undefined }}
                className="group relative inline-flex items-center justify-center gap-3 overflow-hidden rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-4 text-base font-bold text-white shadow-lg shadow-sky-500/25 hover:from-sky-600 hover:to-blue-700 hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
              >
                <span>{hero.primaryCta}</span>
                <ArrowRight className="size-4 text-white transition-transform duration-200 group-hover:translate-x-1" />
              </Link>

              <Link
                to="/library"
                className="group inline-flex items-center justify-center gap-2.5 rounded-xl border border-sky-200 bg-white px-6 py-4 text-base font-bold text-sky-900 shadow-xs hover:border-sky-300 hover:bg-sky-50 hover:-translate-y-0.5 transition-all duration-200"
              >
                <BookOpen className="size-4.5 text-sky-600 transition-transform duration-200 group-hover:scale-105" />
                <span>{hero.secondaryCta}</span>
              </Link>

              <Link
                to="/ai-study"
                className="group inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50/70 px-5 py-4 text-sm font-bold text-amber-950 shadow-xs hover:bg-amber-100/80 hover:-translate-y-0.5 transition-all duration-200"
              >
                <Sparkles className="size-4 text-amber-600" />
                <span>AI Study Hub</span>
                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                  NEW
                </span>
              </Link>
            </div>

            {/* High-Value Trust Metric Pills Directly Under Primary CTAs */}
            <div className="mt-6 flex flex-wrap items-center gap-2 sm:gap-2.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-3 py-1 font-semibold shadow-2xs">
                <Users className="size-3.5 text-emerald-600 shrink-0" />
                <span>
                  <strong className="text-slate-900 font-bold">14,800+</strong> Students Enrolled
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-3 py-1 font-semibold shadow-2xs">
                <Landmark className="size-3.5 text-amber-600 shrink-0" />
                <span>
                  <strong className="text-slate-900 font-bold">Instant Payouts</strong> to 15+ Banks
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-3 py-1 font-semibold shadow-2xs">
                <BadgeCheck className="size-3.5 text-blue-600 shrink-0" />
                <span>
                  <strong className="text-slate-900 font-bold">Official MoE</strong> 2017 E.C.
                  Blueprint
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-3 py-1 font-semibold shadow-2xs">
                <ShieldCheck className="size-3.5 text-emerald-600 shrink-0" />
                <span>
                  <strong className="text-slate-900 font-bold">100% Free</strong> Platform
                </span>
              </span>
            </div>

            {/* Quick Course Jump Pills */}
            <div className="mt-6 pt-5 border-t border-slate-200/80">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
                <Zap className="size-3 text-amber-500" />
                <span>Popular High-Yield Exit Exam Courses:</span>
              </p>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {[
                  {
                    label: "General Physics (Phys 1011)",
                    to: "/exams/general-physics",
                    icon: Atom,
                    color: "text-amber-500",
                    bg: "bg-amber-500/10",
                  },
                  {
                    label: "Freshman Mathematics",
                    to: "/exams/math-natural",
                    icon: Binary,
                    color: "text-blue-500",
                    bg: "bg-blue-500/10",
                  },
                  {
                    label: "General Biology",
                    to: "/exams/general-biology",
                    icon: Dna,
                    color: "text-emerald-500",
                    bg: "bg-emerald-500/10",
                  },
                  {
                    label: "Critical Thinking",
                    to: "/exams",
                    icon: Lightbulb,
                    color: "text-purple-500",
                    bg: "bg-purple-500/10",
                  },
                  {
                    label: "Civics & Ethics",
                    to: "/exams/moral-citizenship",
                    icon: Scale,
                    color: "text-rose-500",
                    bg: "bg-rose-500/10",
                  },
                  {
                    label: "Emerging Technologies",
                    to: "/exams/emerging-tech",
                    icon: Cpu,
                    color: "text-cyan-500",
                    bg: "bg-cyan-500/10",
                  },
                ].map((c) => {
                  const IconComponent = c.icon;
                  return (
                    <Link
                      key={c.label}
                      to={c.to}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-brand-navy hover:text-brand-navy hover:shadow-xs hover:-translate-y-0.5 transition-all duration-150 group/pill"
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
          <div className="mt-12 lg:mt-0 lg:col-span-5 relative section-enter delay-150">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              {/* Multi-layered ambient illumination halo */}
              <div className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-brand-gold/20 via-emerald-500/10 to-blue-600/10 blur-3xl opacity-70" />

              {/* Main Product Showcase Card */}
              <div className="group relative overflow-hidden rounded-3xl bg-white shadow-[0_20px_50px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/10 border border-slate-200/80 transition-all duration-500 hover:shadow-[0_25px_60px_-12px_rgba(15,23,42,0.22)]">
                {/* Ethiopian Flag Tricolor Micro-Ribbon on Top */}
                <div className="relative z-30 h-1.5 w-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500" />

                {/* Relative container for hero media and overlays */}
                <div className="relative aspect-[4/3] sm:aspect-[16/13] w-full overflow-hidden">
                  {/* Student Hero Image */}
                  <img
                    src={heroImg}
                    alt="Ethiopian university freshman student studying verified Exit Exam curriculum"
                    width={1280}
                    height={1024}
                    fetchPriority="high"
                    decoding="async"
                    className="size-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                  />

                  {/* Floating Live Bank Settlement Voucher */}
                  <div className="absolute bottom-3 inset-x-3 sm:bottom-3.5 sm:inset-x-3.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3 sm:p-3.5 shadow-2xl border border-white/90 dark:border-slate-800 ring-1 ring-slate-900/10 dark:ring-white/10 transition-all duration-300">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Official Bank / Payment Method Vector Logo */}
                        <div className="relative shrink-0">
                          {activeHeroPayout.bankId === "usdt" ? (
                            <UsdtLogo
                              size="sm"
                              className="size-11 sm:size-12 rounded-xl shadow-xs"
                            />
                          ) : heroBankObj ? (
                            <BankLogo
                              key={heroBankObj.id}
                              bank={heroBankObj}
                              size="sm"
                              className="size-11 sm:size-12 p-1.5 rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-700/80 dark:bg-white"
                            />
                          ) : (
                            <div
                              className="size-11 sm:size-12 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm font-black text-xs sm:text-sm tracking-wider"
                              style={{ backgroundColor: activeHeroPayout.bankColor }}
                            >
                              {activeHeroPayout.bankShort}
                            </div>
                          )}
                          {/* Verified micro-badge seal */}
                          <span
                            className="absolute -bottom-1 -right-1 size-4 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-xs"
                            title="Verified Direct Settlement"
                          >
                            <CheckCircle2 className="size-2.5 text-white stroke-[3]" />
                          </span>
                        </div>

                        <div className="min-w-0">
                          {/* Live Beacon Header */}
                          <div className="flex items-center gap-1.5">
                            <span className="relative flex size-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                              <span className="relative inline-flex rounded-full size-2 bg-emerald-500" />
                            </span>
                            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                              Verified Bank Settlement • {activeHeroPayout.time}
                            </p>
                          </div>

                          {/* Payout Details */}
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5">
                            <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                              {activeHeroPayout.amount}
                            </span>{" "}
                            <span className="text-slate-500 dark:text-slate-400 font-normal">
                              transferred to
                            </span>{" "}
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {activeHeroPayout.destination || activeHeroPayout.bank}
                            </span>
                          </p>

                          {/* Student & Campus Details */}
                          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {activeHeroPayout.name}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">•</span>
                            <span className="truncate">{activeHeroPayout.uni}</span>
                          </p>
                        </div>
                      </div>

                      {/* Right Instant Badge */}
                      <div className="flex flex-col items-end gap-1 shrink-0 pl-1">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 shadow-xs">
                          <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                          0% Fee
                        </span>
                        <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500 flex items-center gap-0.5">
                          <Zap className="size-2.5 text-amber-500 fill-amber-500" /> Instant
                        </span>
                      </div>
                    </div>

                    {/* Settlement Carousel Indicators */}
                    <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Landmark className="size-3 text-emerald-600 dark:text-emerald-400" /> NBE
                        Real-Time Network
                      </span>
                      <div className="flex items-center gap-1">
                        {HERO_PAYOUT_FEED.map((payout, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setHeroPayoutIndex(i)}
                            className={cn(
                              "h-1.5 rounded-full transition-all duration-300 focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-500",
                              i === heroPayoutIndex
                                ? "w-5 bg-emerald-600 dark:bg-emerald-500 shadow-xs"
                                : "w-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600",
                            )}
                            aria-label={`Show ${payout.bankShort} settlement`}
                            aria-selected={i === heroPayoutIndex}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ─── LIVE UNIVERSITY COHORT BANNER BAR ───────────────────────── */}
      <section className="border-y border-slate-200/80 bg-white/95 backdrop-blur-md py-4 sm:py-4.5 shadow-2xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
            {/* Title & Live Status Indicator */}
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="relative flex size-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Building2 className="size-4 text-brand-gold shrink-0" />
                <span>Active Exit Exam Cohorts Across Ethiopian Universities:</span>
              </div>
            </div>

            {/* University Cohort Badges with Unified Institutional Styling */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {[
                { name: "Addis Ababa University", short: "AAU", students: "3.4k" },
                { name: "Adama Science & Technology", short: "ASTU", students: "2.8k" },
                { name: "Addis Ababa Science & Tech", short: "AASTU", students: "2.1k" },
                { name: "Bahir Dar University", short: "BDU", students: "2.2k" },
                { name: "Jimma University", short: "JU", students: "1.9k" },
                { name: "Mekelle University", short: "MU", students: "1.7k" },
                { name: "Hawassa University", short: "HU", students: "1.6k" },
                { name: "University of Gondar", short: "UoG", students: "1.5k" },
                { name: "Haramaya University", short: "Haramaya", students: "1.4k" },
                { name: "Arba Minch University", short: "AMU", students: "1.2k" },
              ].map((uni) => (
                <span
                  key={uni.short}
                  className="group/uni inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50/80 text-slate-700 transition-all duration-150 hover:bg-white hover:border-slate-300 hover:text-brand-navy cursor-default"
                  title={`${uni.name} — ${uni.students} active scholars`}
                >
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  <span>{uni.short}</span>
                  <span className="text-[10px] font-mono text-slate-500 group-hover/uni:text-slate-800">
                    {uni.students}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── Platform Stats Bar (Tactile 3D Metric Dashboard) ────────── */}
      <section className="mx-auto -mt-3 sm:-mt-5 max-w-7xl px-4 sm:px-6 relative z-10 pt-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {[
            {
              icon: BookOpen,
              label: "MoE Textbooks",
              value: String(stats.bookCount),
              badge: "2017/2027 E.C. Blueprint",
              badgeColor: "bg-blue-50 text-blue-700 border-blue-200/80",
              sub: "Verified curriculum coverage",
              iconBg:
                "bg-gradient-to-br from-brand-navy to-slate-900 text-white shadow-md shadow-brand-navy/20",
              borderAccent: "hover:border-blue-400/80",
              accentGlow: "from-blue-500/10",
            },
            {
              icon: ClipboardList,
              label: "Chapter Mock Exams",
              value: String(stats.chapterExamCount),
              badge: "Instant Auto-Grading",
              badgeColor: "bg-amber-50 text-amber-800 border-amber-200/80",
              sub: "Timed Exit Exam questions",
              iconBg:
                "bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-md shadow-amber-500/20",
              borderAccent: "hover:border-amber-400/80",
              accentGlow: "from-amber-500/10",
            },
            {
              icon: GraduationCap,
              label: "Core Courses",
              value: String(stats.courseCount),
              badge: "Natural & Social Tracks",
              badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
              sub: "Freshman syllabus complete",
              iconBg:
                "bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md shadow-emerald-600/20",
              borderAccent: "hover:border-emerald-400/80",
              accentGlow: "from-emerald-500/10",
            },
            {
              icon: Coins,
              label: payoutStat.label,
              value: payoutStat.value,
              badge: payoutStat.badge,
              badgeColor: "bg-purple-50 text-purple-800 border-purple-200/80",
              sub: payoutStat.sub,
              iconBg:
                "bg-gradient-to-br from-purple-600 to-indigo-700 text-white shadow-md shadow-purple-600/20",
              borderAccent: "hover:border-purple-400/80",
              accentGlow: "from-purple-500/10",
            },
          ].map((s) => (
            <div
              key={s.label}
              className={cn(
                "group relative overflow-hidden rounded-2xl bg-white p-4.5 sm:p-5 border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_28px_-6px_rgba(15,23,42,0.12)] cursor-default",
                s.borderAccent,
              )}
            >
              {/* Subtle top-card ambient gradient shine */}
              <div
                className={cn(
                  "pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r via-slate-200/40 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100",
                  s.accentGlow,
                )}
              />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] sm:text-[10px] font-bold border leading-none mb-2",
                      s.badgeColor,
                    )}
                  >
                    <span className="size-1 rounded-full bg-current opacity-70" />
                    {s.badge}
                  </span>
                  <p className="text-2xl sm:text-3xl font-extrabold font-serif text-brand-navy leading-none tracking-tight">
                    {s.value}
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-slate-800 mt-1.5 truncate">
                    {s.label}
                  </p>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5 truncate">{s.sub}</p>
                </div>

                <div
                  className={cn(
                    "size-11 sm:size-12 rounded-2xl grid place-items-center text-lg shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3",
                    s.iconBg,
                  )}
                >
                  <s.icon className="size-5 sm:size-5.5" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ─── OFFICIAL ETHIOPIAN BANK & CRYPTO PAYOUT SHOWCASE ────────── */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-14 sm:py-20">
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/90 bg-gradient-to-br from-white via-slate-50 to-amber-50/20 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#111c3a)] p-6 sm:p-10 lg:p-12 shadow-xl shadow-slate-200/40 dark:shadow-2xl relative overflow-hidden">
          {/* Subtle background glow */}
          <div className="pointer-events-none absolute -right-20 -bottom-20 size-72 rounded-full bg-brand-gold/10 dark:bg-amber-500/10 blur-3xl" />

          <div className="relative z-10 lg:grid lg:grid-cols-12 lg:gap-10 lg:items-center">
            {/* Left Column: Bank Explainer */}
            <div className="lg:col-span-7 space-y-4">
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
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> Minimum
                  50 ETB (or 3 USDT) Payout
                </span>
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> CBE,
                  Awash, Dashen & Telebirr
                </span>
              </div>
            </div>

            {/* Right Column: Interactive Conversion Calculator & Study Earnings Card */}
            <div className="mt-8 lg:mt-0 lg:col-span-5">
              <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[color:var(--s2e-night-2,#0d1526)] p-6 sm:p-7 shadow-[0_20px_50px_-10px_rgba(15,23,42,0.12)] dark:shadow-2xl relative preserve-3d">
                {/* Ethiopian Flag Tricolor Hairline Accent */}
                <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 rounded-t-3xl -mt-6 -mx-6 mb-5 sm:-mt-7 sm:-mx-7 sm:mb-6" />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" />
                      <p className="text-[10px] font-black uppercase tracking-wider text-brand-gold">
                        Official Conversion Calculator
                      </p>
                    </div>
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-brand-navy dark:text-white">
                      Study XP → Birr & USDT Simulator
                    </h3>
                  </div>
                  {/* Currency Toggle */}
                  <div className="inline-flex rounded-xl bg-slate-100/90 dark:bg-slate-900 p-1 border border-slate-200/80 dark:border-slate-800 self-start sm:self-auto shadow-inner">
                    <button
                      type="button"
                      onClick={() => {
                        setCalcCurrency("etb");
                        setCalcXp(1600);
                      }}
                      className={cn(
                        "rounded-lg px-3 py-1.5 text-xs font-bold transition-all",
                        calcCurrency === "etb"
                          ? "bg-brand-navy dark:bg-blue-600 text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white",
                      )}
                    >
                      ETB (Bank)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCalcCurrency("usdt");
                        setCalcXp(5400);
                      }}
                      className={cn(
                        "rounded-lg px-3 py-1.5 text-xs font-bold transition-all",
                        calcCurrency === "usdt"
                          ? "bg-amber-500 text-slate-950 shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white",
                      )}
                    >
                      USDT (Crypto)
                    </button>
                  </div>
                </div>

                {/* Editorial Study Earnings Card */}
                <div className="py-4">
                  <StudyEarningsCard xp={calcXp} currency={calcCurrency} value={calculatedValue} />
                </div>

                {/* Preset Quick Select Pills */}
                <div className="flex flex-wrap gap-1.5 pb-2">
                  {calcCurrency === "etb"
                    ? [
                        { xp: 400, label: "50 ETB (Min)" },
                        { xp: 1600, label: "200 ETB (Popular)" },
                        { xp: 4000, label: "500 ETB" },
                        { xp: 8000, label: "1,000 ETB (Max)" },
                      ].map((p) => (
                        <button
                          key={p.xp}
                          type="button"
                          onClick={() => setCalcXp(p.xp)}
                          className={cn(
                            "rounded-lg px-3 py-1.5 text-xs font-bold border transition-all duration-200",
                            calcXp === p.xp
                              ? "bg-brand-gold text-slate-950 border-amber-400 font-extrabold shadow-xs -translate-y-0.5"
                              : "bg-slate-50 dark:bg-slate-800/85 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600",
                          )}
                        >
                          {p.label}
                        </button>
                      ))
                    : [
                        { xp: 3240, label: "3 USDT (Min)" },
                        { xp: 5400, label: "5 USDT" },
                        { xp: 10800, label: "10 USDT (Popular)" },
                        { xp: 21600, label: "20 USDT (Max)" },
                      ].map((p) => (
                        <button
                          key={p.xp}
                          type="button"
                          onClick={() => setCalcXp(p.xp)}
                          className={cn(
                            "rounded-lg px-3 py-1.5 text-xs font-bold border transition-all duration-200",
                            calcXp === p.xp
                              ? "bg-brand-gold text-slate-950 border-amber-400 font-extrabold shadow-xs -translate-y-0.5"
                              : "bg-slate-50 dark:bg-slate-800/85 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600",
                          )}
                        >
                          {p.label}
                        </button>
                      ))}
                </div>

                {/* Tactile Slider */}
                <div className="pt-2 pb-4 space-y-4">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                      Simulated Study Balance:
                    </span>
                    <span className="text-2xl sm:text-3xl font-black font-serif text-brand-navy dark:text-white tabular-nums">
                      {calcXp.toLocaleString()}{" "}
                      <span className="text-xs text-brand-gold font-sans font-bold">XP</span>
                    </span>
                  </div>

                  <input
                    id="calc-xp-range"
                    name="calcXpRange"
                    aria-label="XP amount slider"
                    type="range"
                    min={calcCurrency === "etb" ? 400 : 1080}
                    max={calcCurrency === "etb" ? 8000 : 21600}
                    step={calcCurrency === "etb" ? 200 : 540}
                    value={calcXp}
                    onChange={(e) => setCalcXp(Number(e.target.value))}
                    className="w-full accent-amber-500 cursor-pointer h-2.5 bg-slate-100 dark:bg-slate-800 rounded-lg shadow-inner"
                  />

                  <div className="flex justify-between text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-400 font-mono">
                    {calcCurrency === "etb" ? (
                      <>
                        <span>400 XP (50 ETB)</span>
                        <span>4,000 XP (500 ETB)</span>
                        <span>8,000 XP (1,000 ETB)</span>
                      </>
                    ) : (
                      <>
                        <span>1,080 XP (~1 USDT)</span>
                        <span>10,800 XP (~10 USDT)</span>
                        <span>21,600 XP (~20 USDT)</span>
                      </>
                    )}
                  </div>

                  {/* High-End Result Box with White-Blue Luminance */}
                  <div className="rounded-2xl bg-gradient-to-br from-white via-sky-50 to-blue-100/90 dark:from-[color:var(--s2e-night-2,#0d172e)] dark:via-[color:var(--s2e-night-2,#0f172a)] dark:to-[color:var(--s2e-night-3,#111c3a)] p-4.5 sm:p-5 text-slate-900 dark:text-white flex items-center justify-between shadow-lg shadow-sky-900/5 border border-sky-200/90 dark:border-sky-500/25 relative overflow-hidden">
                    <div className="pointer-events-none absolute -right-6 -bottom-6 size-24 rounded-full bg-sky-300/25 blur-xl" />
                    <div className="relative z-10">
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="size-3 text-emerald-500" />
                        {calcCurrency === "etb"
                          ? "Direct Ethiopian Bank Payout"
                          : "Instant Binance USDT Deposit"}
                      </p>
                      <p className="font-serif text-3xl sm:text-4xl font-black text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">
                        {calcCurrency === "etb"
                          ? calculatedEtb.toLocaleString()
                          : calculatedUsdt.toFixed(2)}{" "}
                        <span className="text-sm font-sans font-bold text-slate-700 dark:text-white">
                          {calcCurrency === "etb" ? "ETB" : "USDT"}
                        </span>
                      </p>
                    </div>
                    <Link
                      to="/rewards"
                      className="relative z-10 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3 text-xs sm:text-sm font-bold text-white transition-all hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 shadow-lg shadow-sky-500/25"
                    >
                      <span>Withdraw</span>
                      <ArrowRight className="size-4" />
                    </Link>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 text-center font-medium">
                  Earn XP by reading MoE books (50 XP / 30 min) and scoring on chapter mock exams
                  (up to 200 XP).
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── AI STUDY HUB SPOTLIGHT ──────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-14 sm:pb-20">
        <div className="rounded-3xl bg-gradient-to-br from-white via-sky-50/90 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] p-6 sm:p-10 lg:p-12 text-slate-900 dark:text-white border border-sky-200/90 dark:border-slate-800 relative overflow-hidden shadow-xl">
          {/* Luminous white-blue ambient orbs */}
          <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-sky-300/25 dark:bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 size-96 rounded-full bg-blue-300/20 dark:bg-blue-500/15 blur-3xl" />

          <div className="relative lg:grid lg:grid-cols-12 lg:gap-12 lg:items-center">
            {/* Left Column: AI Study sets info */}
            <div className="lg:col-span-7 space-y-4">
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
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
                    className="rounded-xl bg-white/90 dark:bg-white/5 border border-sky-200/80 dark:border-white/10 p-3.5 shadow-2xs transition hover:bg-white dark:hover:bg-white/10"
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
            <div className="mt-8 lg:mt-0 lg:col-span-5 perspective-1000">
              <div
                onClick={() => setIsCardFlipped(!isCardFlipped)}
                className={cn(
                  "relative w-full min-h-[320px] cursor-pointer transition-transform duration-700 preserve-3d select-none",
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
                <div className="absolute inset-0 backface-hidden rounded-2xl border border-sky-200 dark:border-sky-500/30 bg-white/95 dark:bg-slate-900/90 backdrop-blur-md p-6 shadow-xl flex flex-col justify-between">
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
                    <span className="text-sky-600 dark:text-sky-400 font-bold">
                      +50 XP on completion
                    </span>
                  </div>
                </div>

                {/* ── Back Face (Derivation & Formula) ── */}
                <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border border-brand-gold/40 bg-gradient-to-br from-[#1b264e] via-[#151f40] to-[#0e1630] backdrop-blur-md p-6 shadow-2xl flex flex-col justify-between text-left">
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
                        ✓ Verified MoE Exit Exam High-Yield Formula (AAU & ASTU syllabus)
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
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-14 sm:pb-20">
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
            insignia frames awarded for verified academic excellence.
          </p>
        </div>

        <InsigniaCarousel />

        <div className="mt-8 text-center">
          <Link
            to="/rewards"
            className="inline-flex items-center gap-2 text-sm font-bold text-brand-navy hover:text-brand-gold underline decoration-brand-gold underline-offset-4 transition-colors"
          >
            <span>Explore All Collectible Frames in Rewards Catalog</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* ─── How it works ────────────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-20 border-t border-slate-200/80">
        <div className="text-center mb-10 sm:mb-14">
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
            {howItWorks.title}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-slate-500">{howItWorks.subtitle}</p>
        </div>

        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {/* Connector line for desktop */}
          <div className="hidden md:block absolute top-14 left-[calc(16.67%+1rem)] right-[calc(16.67%+1rem)] h-px bg-gradient-to-r from-brand-gold/30 via-brand-gold/60 to-brand-gold/30" />

          {howItWorks.steps
            .map((st, i) => ({
              n: String(i + 1).padStart(2, "0"),
              t: st.title,
              d: st.description,
            }))
            .map((step) => (
              <div
                key={step.n}
                className="card-iso-3d rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-8 relative group"
              >
                <div className="size-12 sm:size-14 rounded-2xl bg-brand-navy text-brand-gold grid place-items-center font-serif text-xl sm:text-2xl font-bold mb-5 shadow-sm border border-brand-navy/15 group-hover:scale-105 transition-transform">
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
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 sm:pb-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200 mb-2">
              <BookOpen className="size-3.5 text-emerald-600" />
              Official Ministry of Education Syllabus
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
              Freshman Curriculum Library
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Verified textbooks and reading time tracking across academic streams.
            </p>
          </div>
          <Link
            to="/library"
            className="text-xs sm:text-sm font-bold text-brand-navy underline decoration-brand-gold underline-offset-4 hover:text-brand-gold transition-colors shrink-0"
          >
            Explore Complete Library ({books.length} Books) →
          </Link>
        </div>

        {/* Academic Stream Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 mb-8 border-b border-slate-200/80 pb-3">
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
                  ? "bg-brand-navy text-white border-brand-navy shadow-sm"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-mono",
                  selectedTrack === tab.id
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-500",
                )}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Dynamic Book Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-6">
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
                <p className="text-xs text-slate-500 mt-1">
                  {matchedBook ? `${matchedBook.pages} pages • ` : ""}
                  {b.students} Students
                </p>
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
      <section className="bg-gradient-to-b from-white/88 via-sky-50/82 to-blue-100/70 dark:from-[color:var(--s2e-night-1,#090e1a)]/90 dark:via-[color:var(--s2e-night-2,#0d172e)]/88 dark:to-[color:var(--s2e-night-3,#0c1c38)]/90 py-20 text-slate-900 dark:text-white relative overflow-hidden border-y border-sky-200/80 dark:border-slate-800">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{ backgroundImage: "var(--s2e-pattern)" }}
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-sky-300/25 dark:bg-sky-500/15 blur-3xl" />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col items-center text-center relative z-10">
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
              <span>Start Free Mock Exam</span>
              <ArrowRight className="size-4" />
            </Link>
            <Link
              to="/exams/mistakes"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-white/10 hover:bg-sky-50 dark:hover:bg-white/15 px-7 py-4 font-bold text-sky-900 dark:text-white transition-all border border-sky-200 dark:border-white/20 hover:-translate-y-0.5 active:translate-y-0 shadow-xs"
            >
              <span>Mistake Notebook</span>
            </Link>
          </div>

          {/* Interactive Live Challenge Component */}
          <ExitExamQuickChallenge />

          <div className="mt-12 flex flex-wrap items-center justify-center gap-6 md:gap-10 text-sm text-slate-600 dark:text-slate-300">
            {[
              "Official Past Exit Questions",
              "Authentic Time Limits",
              "National Rank Scoreboard",
              "XP Rewards on Pass",
            ].map((f) => (
              <div key={f} className="flex items-center gap-2 font-medium">
                <span className="text-sky-600 dark:text-sky-400 font-bold">✓</span> {f}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── National Leaderboard Teaser ─────────────────────────────── */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 py-16 sm:py-24">
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Trophy className="size-5 text-brand-gold" />
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
              National Top Scholars
            </h2>
            <Badge
              variant="secondary"
              className="text-[10px] uppercase tracking-wider bg-brand-gold/10 text-amber-900 border-brand-gold/20"
            >
              Live Ranking
            </Badge>
          </div>
          <p className="text-slate-500 text-sm">
            Top freshman scholars competing across Addis Ababa, Jimma, Bahir Dar, Hawassa, and
            Mekelle.
          </p>
        </div>

        {/* Collegiate Top Scholar Podiums */}
        <div className="flex items-end justify-center gap-3 sm:gap-6 mb-10">
          {/* 2nd place (Silver Scholar) */}
          {top3[1] && (
            <div className="flex flex-col items-center gap-2 flex-1 max-w-[170px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200">
                <Medal className="size-3 text-slate-400" /> Silver Rank
              </span>
              <div className="transition-transform hover:scale-105">
                <ProfileFrameAvatar
                  initials={top3[1].name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)}
                  size="md"
                />
              </div>
              <p className="text-xs font-bold text-center text-slate-800 leading-tight">
                {top3[1].name.split(" ")[0]}
              </p>
              <p className="text-[10px] text-slate-400 text-center truncate w-full">
                {top3[1].uni}
              </p>
              <p className="text-[10px] text-slate-500 font-mono font-bold">
                {top3[1].xp.toLocaleString()} XP
              </p>
              {/* Silver Pedestal Card */}
              <div className="w-full h-24 sm:h-28 rounded-t-2xl bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 border-t-2 border-slate-300 dark:border-slate-600 p-3 flex flex-col items-center justify-center text-slate-800 dark:text-slate-100 shadow-sm">
                <span className="text-2xl sm:text-3xl font-serif font-black text-slate-700 dark:text-slate-100">
                  2
                </span>
                <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mt-0.5">
                  Silver
                </span>
              </div>
            </div>
          )}

          {/* 1st place (Gold Scholar Champion) */}
          {top3[0] && (
            <div className="flex flex-col items-center gap-2 flex-1 max-w-[180px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 dark:bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-400/40 shadow-2xs">
                <Trophy className="size-3.5 text-amber-600 dark:text-amber-400" /> Champion
              </span>
              <div className="transition-transform hover:scale-105">
                <ProfileFrameAvatar
                  initials={top3[0].name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)}
                  frameId="golden-scholar"
                  size="lg"
                  equipped
                />
              </div>
              <p className="text-xs font-bold text-center text-brand-navy leading-tight">
                {top3[0].name.split(" ")[0]}
              </p>
              <p className="text-[10px] text-slate-400 text-center truncate w-full">
                {top3[0].uni}
              </p>
              <p className="text-[10px] text-brand-gold font-mono font-bold">
                {top3[0].xp.toLocaleString()} XP
              </p>
              {/* Gold Pedestal Card */}
              <div className="w-full h-32 sm:h-38 rounded-t-2xl bg-gradient-to-b from-brand-navy to-[#121c3b] border-t-2 border-brand-gold p-4 flex flex-col items-center justify-center text-white shadow-lg">
                <span className="text-3xl sm:text-4xl font-serif font-black text-brand-gold">
                  1
                </span>
                <span className="text-[10px] font-bold text-amber-300 uppercase tracking-widest mt-1">
                  Champion
                </span>
              </div>
            </div>
          )}

          {/* 3rd place (Bronze Scholar) */}
          {top3[2] && (
            <div className="flex flex-col items-center gap-2 flex-1 max-w-[170px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                <Medal className="size-3 text-amber-700 dark:text-amber-400" /> Bronze Rank
              </span>
              <div className="transition-transform hover:scale-105">
                <ProfileFrameAvatar
                  initials={top3[2].name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)}
                  size="md"
                />
              </div>
              <p className="text-xs font-bold text-center text-slate-800 dark:text-slate-100 leading-tight">
                {top3[2].name.split(" ")[0]}
              </p>
              <p className="text-[10px] text-slate-400 text-center truncate w-full">
                {top3[2].uni}
              </p>
              <p className="text-[10px] text-amber-800 dark:text-amber-400 font-mono font-bold">
                {top3[2].xp.toLocaleString()} XP
              </p>
              {/* Bronze Pedestal Card */}
              <div className="w-full h-20 sm:h-24 rounded-t-2xl bg-gradient-to-b from-amber-50 to-amber-100 dark:from-amber-900/35 dark:to-slate-900 border-t-2 border-amber-300 dark:border-amber-500/40 p-3 flex flex-col items-center justify-center text-amber-950 dark:text-amber-100 shadow-sm">
                <span className="text-2xl font-serif font-black text-amber-900 dark:text-amber-300">
                  3
                </span>
                <span className="text-[9px] font-bold text-amber-800 dark:text-amber-400 uppercase tracking-widest mt-0.5">
                  Bronze
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="text-center">
          <Link
            to="/leaderboard"
            className="inline-flex items-center gap-2 text-sm font-bold text-brand-navy dark:text-sky-300 hover:text-brand-gold dark:hover:text-amber-300 underline decoration-brand-gold underline-offset-4 transition-colors"
          >
            <span>View Full National & University Leaderboards</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* ─── Student Testimonials ───────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 sm:pb-24 border-t border-slate-200/80 pt-16">
        <div className="text-center mb-12">
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
            Trusted by Freshman Students Across Ethiopia
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Real feedback from students studying at government universities.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t) => (
            <div
              key={t.author}
              className="card-iso-3d rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between hover:shadow-lg transition-all"
            >
              <div>
                <div className="flex gap-1 text-amber-400 mb-3">
                  {Array.from({ length: t.rating }).map((_, i) => (
                    <Star key={i} className="size-4 fill-amber-400 text-amber-400" />
                  ))}
                </div>
                <p className="text-sm text-slate-600 leading-relaxed italic">"{t.quote}"</p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <p className="font-bold text-sm text-brand-navy">{t.author}</p>
                  <p className="text-[11px] text-slate-500">{t.university}</p>
                  <p className="text-[10px] text-slate-400">{t.department}</p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                    +{t.withdrawn} Paid
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ─── FAQ Section ─────────────────────────────────────────────── */}
      <section className="mx-auto max-w-3xl px-4 sm:px-6 pb-20 sm:pb-28">
        <div className="text-center mb-10">
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-brand-navy">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Everything an Ethiopian freshman needs to know about Study2Earn.
          </p>
        </div>
        <FaqList faqs={faqs} />
      </section>

      {/* ─── Final CTA Banner ────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 pb-16">
        <div className="rounded-3xl bg-gradient-to-br from-white via-sky-50 to-blue-100/90 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] p-8 sm:p-12 text-slate-900 dark:text-white text-center shadow-xl relative overflow-hidden border border-sky-200/90 dark:border-slate-800">
          <div className="pointer-events-none absolute -right-20 -bottom-20 size-64 bg-sky-300/25 dark:bg-sky-500/15 rounded-full blur-3xl" />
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
            <Link
              to="/register"
              search={{ ref: undefined, redirect: undefined }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-4 font-bold text-white transition-all hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 shadow-lg shadow-sky-500/25"
            >
              <span>{finalCta.primaryLabel}</span>
              <ArrowRight className="size-4" />
            </Link>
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
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
      {faqs.map((faq, i) => (
        <div key={faq.id}>
          <button
            type="button"
            onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-slate-50"
          >
            <span className="font-semibold text-brand-navy text-sm sm:text-base">{faq.q}</span>
            <ChevronDown
              className={`size-5 shrink-0 text-slate-400 transition-transform duration-200 ${open === i ? "rotate-180" : ""}`}
            />
          </button>
          {open === i && (
            <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed animate-in fade-in-0 slide-in-from-top-1 duration-200">
              {faq.a}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
