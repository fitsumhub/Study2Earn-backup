import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  ExternalLink,
  Globe,
  Layers,
  LayoutDashboard,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  Trophy,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { useRef, useState } from "react";

import {
  BrowserFrame,
  DeckBrand,
  SlideHeader,
  SlideShell,
  StatusBadge,
} from "@/components/presentation/SlidePrimitives";
import { DeckTilt } from "@/components/presentation/DeckTilt";
import { hubLink, useLinkLines } from "@/components/presentation/deck-links";
import { HeroDevice } from "@/components/presentation/HeroDevice";
import { Scene3D } from "@/components/presentation/Scene3D";
import {
  CountText,
  CountUp,
  drawProps,
  revealProps,
  useDeckMotion,
} from "@/components/presentation/deck-motion";
import {
  EXISTING_BUSINESS_RULES,
  PROJECT_LINKS,
  PROJECT_META,
  RESEARCH_CITATIONS,
} from "@/presentation/data/presentationContent";
import type { SlideMeta } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";

/* ── Slide 01 — Cover ─────────────────────────────────────────────────────── */
const COVER_STATS = [
  { to: 7100, label: "MCQs across 22 courses", color: "text-[#DBA01E]" },
  { to: 142, label: "Chapters structured", color: "text-[#FAF0EE]" },
  { to: 43, label: "Cataloged modules (32 PDFs)", color: "text-[#DE7A6A]" },
  { to: 26, label: "Admin RBAC sections", color: "text-[#93C3CA]" },
] as const;

const COVER_VIEWS = [
  { id: "dark", badge: "Dark", src: "/presentation/screenshots/hero-dark.webp" },
  { id: "light", badge: "Light", src: "/presentation/screenshots/live-home.webp" },
] as const;

/** Seconds before the first figure starts to count: it starts when the figure has appeared. */
const COVER_COUNT_DELAY = 0.47;

export function CoverSlide({ meta }: { meta: SlideMeta }) {
  const [view, setView] = useState<"dark" | "light">("dark");

  return (
    <SlideShell meta={meta} hideFooter>
      <div className="flex min-h-0 flex-1 flex-col justify-between gap-4">
        {/* Top Keynote Bar */}
        <div className="s2e-cover-bar flex items-center gap-2.5 border-b border-[#FAF0EE]/10 pb-3.5">
          <DeckBrand theme="dark" />
          <span className="s2e-cover-uni ml-auto rounded-full border border-[#FAF0EE]/15 bg-[#201311] px-3.5 py-1 text-[12.5px] font-semibold tracking-wide text-[#E4D9D7]">
            {PROJECT_META.university} · Final Year Project · {PROJECT_META.edition}
          </span>
          <StatusBadge status="LIVE" theme="dark" label="Live Platform" />
        </div>

        {/* Title, figures and team on the left, the product on the right */}
        <div className="s2e-cover-grid grid min-h-0 flex-1 grid-cols-12 items-center gap-8">
          <div className="s2e-cover-text col-span-6 flex min-h-0 flex-col justify-between gap-7">
            <div className="s2e-cover-intro">
              <div className="s2e-cover-eyebrow mb-3.5 inline-flex items-center gap-2 rounded-full border border-[#DBA01E]/30 bg-[#DBA01E]/10 px-3.5 py-1 text-[12px] font-bold uppercase tracking-[0.13em] text-[#ECD96E]">
                <span className="size-1.5 shrink-0 rounded-full bg-[#DBA01E]" />
                Ethiopian University Learning &amp; Exit-Exam Platform
              </div>
              <h1 className="s2e-cover-name font-serif text-[74px] font-bold leading-[0.98] tracking-tight text-[#FAF0EE]">
                Study<span className="text-[#DBA01E]">2</span>
                <span className="bg-gradient-to-r from-[#EEA599] to-[#C05343] bg-clip-text text-transparent">
                  Earn
                </span>
              </h1>
              <p className="mt-4 text-[21px] font-semibold leading-[28px] text-[#FAF0EE]">
                {PROJECT_META.title}
              </p>
              <p className="mt-2.5 text-pretty text-[16px] leading-[25px] text-[#CABEBC]">
                Uniting structured MoE learning resources, AI study assistance, timed mock exams,
                and server-verified incentives in one unified web &amp; PWA platform.
              </p>
            </div>

            {/* Clean Architectural Hairline KPI Ledger (No Box Clutter) */}
            <div
              data-enter="group"
              className="s2e-cover-stats s2e-keep-cols grid grid-cols-[1.16fr_1fr] gap-x-5 gap-y-3.5 border-y border-[#FAF0EE]/12 py-4"
            >
              {COVER_STATS.map((s, i) => (
                <div key={s.label} data-enter="block" className="flex items-baseline gap-3">
                  <span
                    className={cn(
                      "font-serif text-[36px] font-bold leading-none s2e-deck-tabular",
                      s.color,
                    )}
                  >
                    <CountUp to={s.to} delay={COVER_COUNT_DELAY + i * 0.07} />
                  </span>
                  <span className="text-[14px] font-medium leading-tight text-[#CABEBC]">
                    {s.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Footer Credits & Live Portal CTA */}
            <div className="s2e-cover-credits flex items-center justify-between gap-5">
              <div data-enter="block" className="min-w-0 text-[13.5px] leading-snug text-[#CABEBC]">
                <div className="text-[16px] font-semibold text-[#FAF0EE]">
                  Fitsum Enunu · Zinabu Tafese · Eshetu Abebaw
                </div>
                <div className="mt-1 text-pretty">
                  Advisor: {PROJECT_META.advisor} · {PROJECT_META.college}
                </div>
              </div>
              <a
                href={PROJECT_LINKS.live}
                target="_blank"
                rel="noreferrer"
                className="s2e-lift inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-[#C05343] to-[#873226] px-4 py-2.5 text-sm font-bold text-[#FFFFFF] shadow-lg shadow-[#9E3B2E]/35 hover:brightness-110"
              >
                Live Portal
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Product preview: a floating laptop with the study objects in orbit around it */}
          <div className="s2e-cover-visual col-span-6 -mr-12">
            <HeroDevice
              views={COVER_VIEWS}
              activeView={view}
              alt="Study2Earn homepage preview"
              url="study2earn.vercel.app"
              sceneLabel="Decorative 3D scene: study cards, books, a graduation cap and XP coins in orbit around the homepage preview"
            />
            <div
              data-enter="block"
              className="relative z-20 flex flex-wrap items-center justify-center gap-x-4 gap-y-2"
            >
              <div className="inline-flex rounded-xl border border-[#FAF0EE]/15 bg-[#130B0A]/90 p-0.5">
                {(["dark", "light"] as const).map((v) => {
                  const on = view === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setView(v)}
                      aria-pressed={on}
                      className={cn(
                        "rounded-lg px-3.5 py-1.5 text-[12.5px] font-bold transition active:scale-[0.97]",
                        on
                          ? "bg-[#873226] text-[#FAF0EE] shadow-xs"
                          : "text-[#CABEBC] hover:text-[#FAF0EE]",
                      )}
                    >
                      {v === "dark" ? "Dark Theme" : "Light Theme"}
                    </button>
                  );
                })}
              </div>
              <span className="text-[13px] font-medium text-[#CABEBC]">
                Actual production UI capture
              </span>
            </div>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 02 — The Vision ────────────────────────────────────────────────── */
export function VisionSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const pillars = [
    {
      icon: Sparkles,
      title: "AI-Assisted Studying",
      desc: "Turn university PDFs, slide decks, and scans into structured notes, flashcards, quizzes, and guided Q&A.",
      accent: "bg-[#873226]/12 text-[#9E3B2E]",
      line: "border-l-[#9E3B2E]",
    },
    {
      icon: ClipboardCheck,
      title: "Exit-Exam Readiness",
      desc: "Simulate timed MCQ assessments aligned with MoE freshman and department exit-exam structures.",
      accent: "bg-[#0F6973]/12 text-[#0F6973]",
      line: "border-l-[#0F6973]",
    },
    {
      icon: Award,
      title: "Evidence-Backed Gamification",
      desc: "Use XP, streaks, milestones, badges, and leaderboards to sustain study consistency week after week.",
      accent: "bg-[#D4961A]/14 text-[#884918]",
      line: "border-l-[#D4961A]",
    },
    {
      icon: Wallet,
      title: "Tangible Incentives",
      desc: "Connect server-verified learning effort to transparent ETB & USDT reward mechanisms with staff oversight.",
      accent: "bg-emerald-600/12 text-emerald-700",
      line: "border-l-emerald-700",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Background and Vision"
        title="Reimagining How Ethiopian Students Prepare & Succeed"
        subtitle="Uniting AI study tools, structured exam practice, and verified incentives in one accessible web platform."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-center gap-10">
        {/* Manifesto Anchor */}
        <div className="col-span-5 flex flex-col justify-center">
          <div
            {...revealProps(deck, 1)}
            className="relative overflow-hidden rounded-3xl border border-[#DBA01E]/25 bg-[#201311] p-8 text-[#FAF0EE] shadow-2xl"
          >
            <div className="s2e-tibeb-stripe absolute inset-x-0 top-0 h-1" aria-hidden="true" />
            <div className="mb-5 inline-flex size-11 items-center justify-center rounded-xl bg-[#873226] text-white shadow-md shadow-[#9E3B2E]/40">
              <Target className="size-5" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#DBA01E]">
              Core Mission
            </p>
            <p className="mt-3 font-serif text-[23px] font-semibold leading-snug text-[#FAF0EE]">
              Move university preparation from scattered, passive PDFs to{" "}
              <span className="text-[#DE7A6A]">measurable</span>,{" "}
              <span className="text-[#DBA01E]">engaging</span>, and server-verified mastery.
            </p>
            <div className="mt-5 border-t border-[#FAF0EE]/12 pt-4">
              <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#93C3CA]">
                Literature &amp; Policy Grounding · §1.1 &amp; References
              </div>
              <div className="grid grid-cols-2 gap-2">
                {RESEARCH_CITATIONS.map((c) => (
                  <div
                    key={c.cite}
                    className="rounded-xl border border-[#FAF0EE]/10 bg-[#FAF0EE]/[0.04] px-2.5 py-2"
                  >
                    <div className="text-[11px] font-bold text-[#DBA01E]">{c.cite}</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-[#CABEBC]">{c.focus}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Editorial Hairline Pillars (Breaks away from 2x2 boxed cards) */}
        <div className="col-span-7 flex flex-col divide-y divide-[#ECDCD8]">
          {pillars.map((p, idx) => (
            <div
              key={p.title}
              {...revealProps(deck, idx + 1)}
              className="flex items-start gap-5 py-4 first:pt-1 last:pb-1"
            >
              <div className="flex shrink-0 items-center gap-3 pt-0.5">
                <span className="font-mono text-xs font-bold text-[#695B58] s2e-deck-tabular">
                  0{idx + 1}
                </span>
                <div
                  className={cn(
                    "inline-flex size-10 items-center justify-center rounded-xl",
                    p.accent,
                  )}
                >
                  <p.icon className="size-5" />
                </div>
              </div>
              <div className={cn("min-w-0 flex-1 border-l-2 pl-4", p.line)}>
                <h3 className="font-serif text-[17.5px] font-bold leading-snug text-[#261715]">
                  {p.title}
                </h3>
                <p className="mt-1 text-[13.5px] leading-relaxed text-[#544542]">{p.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 03 — The Problem ───────────────────────────────────────────────── */
export function ProblemSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const problems = [
    {
      num: "01",
      severity: "High",
      title: "Lack of Structured Digital Resources (D1 / D6)",
      detail:
        "Books circulate via printed photocopies & unstructured Telegram PDFs without search, versioning, or campus parity.",
      icon: BookOpen,
    },
    {
      num: "02",
      severity: "High",
      title: "Absence of Timed Exam Practice (D3)",
      detail:
        "Students lack chapter-level timed MCQ drills matching exit-exam pacing, triggering exam anxiety & poor time management.",
      icon: ClipboardCheck,
    },
    {
      num: "03",
      severity: "High",
      title: "Steep Engagement & Motivation Drop (D5)",
      detail:
        "Passive reading produces rapid drop-offs without instant feedback, streaks, or peer accountability.",
      icon: TrendingDown,
    },
    {
      num: "04",
      severity: "Medium",
      title: "No Progress Tracking or Cohort Analytics (D2 / D4)",
      detail:
        "Learners cannot pinpoint topic mastery gaps, and advisors lack data to spot struggling cohorts early.",
      icon: BarChart3,
    },
    {
      num: "05",
      severity: "High",
      title: "Absent Tangible Incentives (Problem 5)",
      detail:
        "Sustained preparation receives zero recognized achievement or economic support for disadvantaged students.",
      icon: Coins,
    },
    {
      num: "06",
      severity: "Medium",
      title: "Missing Peer Referral & Study Growth (Problem 6)",
      detail:
        "Informal prep lacks structured campus invitation tiers or collaborative cohort adoption.",
      icon: Users,
    },
    {
      num: "07",
      severity: "Medium",
      title: "No Administrative Oversight or Audit Trail (D7)",
      detail:
        "Registrars and staff lack content publishing workflows, anti-abuse moderation, and audited payout records.",
      icon: Shield,
    },
  ];

  const nationalStats = [
    {
      num: "40+",
      label: "Public Universities",
      note: "Up from 2 in 1991 (§1.1.1)",
      color: "text-[#93C3CA]",
    },
    {
      num: ">800K",
      label: "Annual Enrollment",
      note: "National scale (§1.1.1)",
      color: "text-[#FAF0EE]",
    },
    {
      num: "50%",
      label: "MoE Pass Mark",
      note: "BR-03 Exit Exam threshold",
      color: "text-[#DBA01E]",
    },
    {
      num: ">50%",
      label: "Early Failure Rate",
      note: "Addis Fortune, Jul 2023",
      color: "text-[#DE7A6A]",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Statement of the Problem · §1.2 & §2.1"
        title="Seven Systemic Preparation Deficiencies Under Exit-Exam Stakes"
        subtitle="National policy rules (BR-01–BR-06) paired with field research from 15 students, 5 instructors, and 2 registrars."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-7">
        {/* Left: Statistical Context + Business Rules BR-01–BR-06 */}
        <div className="s2e-flow-gap col-span-4 flex flex-col justify-between rounded-3xl border border-[#DBA01E]/25 bg-gradient-to-b from-[#201311] to-[#130B0A] p-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DBA01E]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#DBA01E]">
              Cited National Context · §1.1 &amp; §2.1
            </span>
            <h3 className="mt-2 font-serif text-[18px] font-bold leading-snug text-[#FAF0EE]">
              Scale, Stakes &amp; Policy Rules
            </h3>
          </div>

          <div className="s2e-stats s2e-flush grid grid-cols-2 divide-x divide-y divide-[#FAF0EE]/10 border-y border-[#FAF0EE]/12">
            {nationalStats.map((stat, idx) => (
              <div key={stat.label} className={cn("py-2.5", idx % 2 === 0 ? "pr-3" : "pl-3.5")}>
                <div
                  className={cn(
                    "font-serif text-[26px] font-bold leading-none s2e-deck-tabular",
                    stat.color,
                  )}
                >
                  <CountText text={stat.num} />
                </div>
                <div className="mt-1 text-[11px] font-semibold text-[#FAF0EE]">{stat.label}</div>
                <div className="text-[9.5px] text-[#A49896]">{stat.note}</div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 rounded-xl border border-[#FAF0EE]/10 bg-[#FAF0EE]/[0.03] p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#93C3CA]">
              Active MoE Business Rules (§2.1.2)
            </div>
            {EXISTING_BUSINESS_RULES.slice(0, 4).map((b) => (
              <div key={b.id} className="flex items-start gap-2 text-[10.5px] leading-snug">
                <span className="shrink-0 font-mono font-bold text-[#DBA01E]">{b.id}</span>
                <span className="text-[#CABEBC]">{b.rule}</span>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[11px] leading-snug text-emerald-200">
            <strong className="text-emerald-300">&gt;60% urban smartphone access</strong> (ETC 2024
            / §1.1.3) supports zero-install mobile web access.
          </div>
        </div>

        {/* Right: All 7 Documented Problems from Section 1.2 & Drawbacks D1–D7 */}
        <div className="col-span-8 flex flex-col justify-between">
          <div className="mb-1.5 flex items-center justify-between border-b border-[#FAF0EE]/12 pb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#DBA01E]">
              Seven Deficiencies (§1.2) · Drawback Matrix (D1–D7)
            </span>
            <span className="rounded-full bg-[#FAF0EE]/8 px-2.5 py-0.5 text-[10px] font-semibold text-[#CABEBC]">
              22 Campus Interviews
            </span>
          </div>

          <div className="flex flex-1 flex-col justify-between divide-y divide-[#FAF0EE]/10">
            {problems.map((p, idx) => (
              <div
                key={p.num}
                {...revealProps(deck, Math.min(idx + 1, 5))}
                className="flex items-center gap-3.5 py-1.5"
              >
                <span className="w-7 shrink-0 font-serif text-[19px] font-bold text-[#DE7A6A] s2e-deck-tabular">
                  {p.num}
                </span>
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#873226]/22 text-[#DBA01E]">
                  <p.icon className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13.5px] font-bold text-[#FAF0EE]">{p.title}</h3>
                    <span
                      className={cn(
                        "shrink-0 rounded px-1.5 py-0 text-[9px] font-bold uppercase",
                        p.severity === "High"
                          ? "bg-[#C05343]/25 text-[#EEA599]"
                          : "bg-[#DBA01E]/20 text-[#ECD96E]",
                      )}
                    >
                      {p.severity}
                    </span>
                  </div>
                  <p className="text-[11.5px] leading-snug text-[#A49896]">{p.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 04 — The Solution ──────────────────────────────────────────────── */
export function SolutionSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const [focus, setFocus] = useState<number | null>(null);
  const rows = [
    {
      dim: "Study Materials",
      icon: BookOpen,
      before: "Printed MoE books & unstructured Telegram PDFs",
      after: "Searchable library (43 cataloged · 32 bundled PDFs)",
    },
    {
      dim: "Personal Study Aids",
      icon: Sparkles,
      before: "Manual highlighting & handwritten notes",
      after: "AI Study notes, flashcards, quizzes & tutor",
    },
    {
      dim: "Exam Practice",
      icon: ClipboardCheck,
      before: "Untimed paper sheets, self-graded",
      after: "Timed server-graded MCQs + mistake review",
    },
    {
      dim: "Motivation & Rewards",
      icon: Trophy,
      before: "Intrinsic discipline only; no structured incentive",
      after: "XP ledger & leaderboards; 10 XP = 1 ETB (manual payouts)",
    },
    {
      dim: "Oversight & Trust",
      icon: ShieldCheck,
      before: "No admin tools, analytics, or audit trail",
      after: "26-section RBAC console + immutable audit logs",
    },
    {
      dim: "Access & Cost",
      icon: Globe,
      before: "Physical library access & photocopy fees",
      after: "Free web & installable PWA · English & Amharic",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Solution: Before vs After"
        title="From Informal Habits to One Integrated Platform"
        subtitle="Comparing the existing preparation landscape with Study2Earn's server-backed architecture (Table 2.1)."
      />

      <div className="s2e-tx" data-focus={focus === null ? undefined : "on"}>
        <div className="s2e-tx-head">
          <span>Dimension</span>
          <span className="s2e-tx-h-before">Before · Informal Ecosystem</span>
          <span />
          <span className="s2e-tx-h-after">After · Study2Earn (Jan 2027)</span>
        </div>
        <div className="s2e-tx-body">
          {rows.map((r, idx) => {
            const Icon = r.icon;
            const pressed = focus === idx;
            return (
              <button
                key={r.dim}
                type="button"
                aria-pressed={pressed}
                onClick={() => setFocus(pressed ? null : idx)}
                {...revealProps(deck, idx + 1)}
                className="s2e-tx-row"
              >
                <span className="s2e-tx-dim">
                  <span className="s2e-tx-icon">
                    <Icon aria-hidden="true" />
                  </span>
                  <span className="s2e-tx-name font-serif">{r.dim}</span>
                </span>
                <span className="s2e-tx-cell s2e-tx-before">
                  <span className="s2e-tx-tag">Before</span>
                  <XCircle className="s2e-tx-mark" aria-hidden="true" />
                  <span className="s2e-tx-text">{r.before}</span>
                </span>
                <span className="s2e-tx-arrow" aria-hidden="true">
                  <ArrowRight />
                </span>
                <span className="s2e-tx-cell s2e-tx-after">
                  <span className="s2e-tx-tag">After</span>
                  <CheckCircle2 className="s2e-tx-mark" aria-hidden="true" />
                  <span className="s2e-tx-text">{r.after}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-[12.5px] text-[#695B58]">
        <span>
          Migrated from June 2026 <code className="font-mono">localStorage</code> prototype to
          PostgreSQL + server validation.
        </span>
        <span className="rounded-full border border-[#F7CDC5] bg-[#FEF5F3] px-3 py-0.5 text-[11px] font-semibold text-[#9E3B2E]">
          Free for students · Server-verified
        </span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 05 — Platform Overview ─────────────────────────────────────────── */
export function PlatformOverviewSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const [hovered, setHovered] = useState<string | null>(null);
  const diagramRef = useRef<HTMLDivElement>(null);
  useLinkLines(diagramRef, hubLink);

  const modules = [
    {
      icon: LayoutDashboard,
      title: "Student Dashboard",
      at: 1,
      desc: "XP wallet, streak, reading time & quick actions",
      status: "LIVE" as const,
    },
    {
      icon: Sparkles,
      title: "AI Study Workspace",
      at: 0,
      desc: "PDF/PPTX OCR, notes, flashcards, quiz & tutor",
      status: "LIVE" as const,
    },
    {
      icon: BookOpen,
      title: "Digital Library",
      at: 2,
      desc: "43 cataloged modules · 32 with bundled PDFs",
      status: "PARTIAL" as const,
    },
    {
      icon: ClipboardCheck,
      title: "Mock & Exit Exams",
      at: 2,
      desc: "7,100 MCQs · 23/142 open in Jan 2027 snapshot",
      status: "PARTIAL" as const,
    },
    {
      icon: Award,
      title: "XP & Achievements",
      at: 2,
      desc: "Ledger, 6 certificates, 10 frames, leaderboard",
      status: "LIVE" as const,
    },
    {
      icon: Wallet,
      title: "Rewards & Payouts",
      at: 1,
      desc: "15 banks + Telebirr + USDT (manual transfer)",
      status: "MANUAL" as const,
    },
    {
      icon: Shield,
      title: "Admin Console",
      at: 1,
      desc: "26 RBAC sections · 8 roles · audit logs",
      status: "LIVE" as const,
    },
  ];

  /** A connector's colour: the hovered module's is brightest, and the AI Study connector is gold. */
  const stroke = (title: string) =>
    hovered === title
      ? "var(--line-active)"
      : title === "AI Study Workspace"
        ? "var(--line-gold)"
        : "var(--line-teal)";

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Platform Overview"
        title="Seven Integrated Modules Around One Core Engine"
        subtitle="Hover any module to trace its connection to Study2Earn's unified identity, RBAC, and XP ledger."
      />

      <div
        ref={diagramRef}
        className="s2e-diagram relative grid min-h-0 flex-1 grid-cols-12 items-center gap-5"
      >
        <svg
          className="s2e-diagram-lines pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          {modules.map((m) => (
            <path
              key={m.title}
              {...drawProps(deck, m.at)}
              data-from={m.title}
              data-to="core"
              fill="none"
              style={{ stroke: stroke(m.title) }}
              strokeWidth={hovered === m.title ? 3 : 1.8}
              strokeLinecap="round"
            />
          ))}
          {/* Signal dots run along each connector, from its module into the core. Motion only. */}
          {modules.map((m) => (
            <path
              key={`${m.title}-signal`}
              data-from={m.title}
              data-to="core"
              className="s2e-dk-flow"
              fill="none"
              strokeDasharray="2 12"
              strokeLinecap="round"
              strokeWidth={hovered === m.title ? 3.6 : 2.8}
              style={{
                stroke: stroke(m.title),
                opacity: deck.animationsOn && deck.step >= m.at ? 1 : 0,
              }}
            />
          ))}
        </svg>

        <div className="relative z-10 col-span-4 flex flex-col gap-3.5">
          {[modules[0], modules[6], modules[5]].map((m) => {
            const isHovered = hovered === m.title;
            return (
              <DeckTilt key={m.title}>
                <div
                  onMouseEnter={() => setHovered(m.title)}
                  onMouseLeave={() => setHovered(null)}
                  {...revealProps(deck, 1)}
                  data-node={m.title}
                  className={cn(
                    "rounded-2xl border bg-[#201311]/95 p-4 transition duration-200",
                    isHovered
                      ? "border-[#DBA01E]/70 shadow-lg shadow-[#DBA01E]/10"
                      : "border-[#FAF0EE]/12 hover:border-[#DE7A6A]/50",
                  )}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="inline-flex size-9 items-center justify-center rounded-xl bg-[#873226]/22 text-[#DE7A6A]">
                      <m.icon className="size-4.5" />
                    </div>
                    <StatusBadge
                      status={m.status}
                      theme="dark"
                      label={m.status}
                      className="px-2 py-0 text-[9px]"
                    />
                  </div>
                  <h3 className="text-[15px] font-bold text-[#FAF0EE]">{m.title}</h3>
                  <p className="mt-0.5 text-[12px] text-[#A49896]">{m.desc}</p>
                </div>
              </DeckTilt>
            );
          })}
        </div>

        <div className="s2e-phone-first relative z-10 col-span-4 flex flex-col items-center justify-center gap-5">
          <div data-enter="block" className="relative flex items-center justify-center">
            <span
              aria-hidden="true"
              className="s2e-dk-halo pointer-events-none absolute left-1/2 top-1/2 -z-10"
            />
            <Scene3D
              kind="core"
              label="Decorative 3D ring of seven orbs around the Study2Earn Core"
              className="s2e-core-ring pointer-events-none absolute left-1/2 top-1/2 size-[268px] -translate-x-1/2 -translate-y-1/2 -z-10"
            />
            <div
              data-node="core"
              className="s2e-core relative flex size-48 flex-col items-center justify-center rounded-full border-2 border-[#DE7A6A]/55 bg-gradient-to-br from-[#873226]/28 via-[#201311] to-[#0F6973]/28 p-5 text-center shadow-[0_0_60px_rgba(158,59,46,0.35)]"
            >
              <img
                src="/brand/png/app-icon-192.png"
                alt="Study2Earn Core"
                className="mb-2 size-11 rounded-xl shadow-lg"
              />
              <div className="font-serif text-base font-bold text-[#FAF0EE]">Study2Earn Core</div>
              <div className="mt-1 text-[10.5px] font-medium text-[#ECD96E]">
                Auth · RBAC · XP Ledger · Postgres RLS
              </div>
            </div>
          </div>

          <DeckTilt className="w-full">
            <div
              data-node={modules[1].title}
              onMouseEnter={() => setHovered(modules[1].title)}
              onMouseLeave={() => setHovered(null)}
              className={cn(
                "relative z-10 w-full rounded-2xl border bg-[#201311] p-4 shadow-lg transition duration-200",
                hovered === modules[1].title
                  ? "border-[#DBA01E]/75 shadow-[#DBA01E]/15"
                  : "border-[#FAF0EE]/15 hover:border-[#DBA01E]/50",
              )}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="inline-flex size-9 items-center justify-center rounded-xl bg-[#DBA01E]/18 text-[#DBA01E]">
                  <Layers className="size-4.5" />
                </div>
                <StatusBadge
                  status="LIVE"
                  theme="dark"
                  label="LIVE"
                  className="px-2 py-0 text-[9px]"
                />
              </div>
              <h3 className="text-[15px] font-bold text-[#FAF0EE]">{modules[1].title}</h3>
              <p className="mt-0.5 text-[12px] text-[#A49896]">{modules[1].desc}</p>
            </div>
          </DeckTilt>
        </div>

        <div className="relative z-10 col-span-4 flex flex-col gap-3.5">
          {[modules[2], modules[3], modules[4]].map((m) => {
            const isHovered = hovered === m.title;
            return (
              <DeckTilt key={m.title}>
                <div
                  onMouseEnter={() => setHovered(m.title)}
                  onMouseLeave={() => setHovered(null)}
                  {...revealProps(deck, 2)}
                  data-node={m.title}
                  className={cn(
                    "rounded-2xl border bg-[#201311]/95 p-4 transition duration-200",
                    isHovered
                      ? "border-[#DBA01E]/70 shadow-lg shadow-[#DBA01E]/10"
                      : "border-[#FAF0EE]/12 hover:border-[#DBA01E]/50",
                  )}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="inline-flex size-9 items-center justify-center rounded-xl bg-[#DBA01E]/18 text-[#DBA01E]">
                      <m.icon className="size-4.5" />
                    </div>
                    <StatusBadge
                      status={m.status}
                      theme="dark"
                      label={m.status}
                      className="px-2 py-0 text-[9px]"
                    />
                  </div>
                  <h3 className="text-[15px] font-bold text-[#FAF0EE]">{m.title}</h3>
                  <p className="mt-0.5 text-[12px] text-[#A49896]">{m.desc}</p>
                </div>
              </DeckTilt>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px] font-medium text-[#E4D9D7]">
        <span>Plus: Bilingual EN/አማ UI</span>
        <span className="text-[#A49896]" aria-hidden="true">
          ·
        </span>
        <span>Blog &amp; Search</span>
        <span className="text-[#A49896]" aria-hidden="true">
          ·
        </span>
        <span>Broadcast Notifications</span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 06 — Student Experience ────────────────────────────────────────── */
export function StudentExperienceSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const steps = [
    { n: "01", title: "Sign In", desc: "Email / Google · +50 XP" },
    { n: "02", title: "Study", desc: "Library, AI Study & exams" },
    { n: "03", title: "Earn XP", desc: "Server-verified credits" },
    { n: "04", title: "Track", desc: "Mistakes & rank ledger" },
    { n: "05", title: "Redeem", desc: "Frames & payouts" },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Student Journey"
        title="Student Journey in Five Connected Steps"
        subtitle="Designed for low-friction mobile and desktop access with bilingual English and Amharic interfaces."
      />

      {/* Connected 5-Node Horizontal Timeline Rail */}
      <div {...revealProps(deck, 1)} className="relative mb-5 px-2">
        <div
          className="s2e-phone-hidden absolute left-12 right-12 top-5 h-[2px] bg-gradient-to-r from-[#9E3B2E] via-[#0F6973] to-[#D4961A] opacity-35"
          aria-hidden="true"
        />
        <div className="s2e-timeline relative grid grid-cols-5 gap-4 [--dot:40px]">
          {steps.map((s, i) => (
            <div key={s.n} className="flex flex-col items-center text-center">
              <div
                className={cn(
                  "flex size-10 items-center justify-center rounded-full border-4 border-[#FCF7F5] text-xs font-black text-white shadow-sm s2e-deck-tabular",
                  i === 4
                    ? "bg-[#D4961A] text-[#1C0F0C]"
                    : i % 2 === 0
                      ? "bg-[#9E3B2E]"
                      : "bg-[#0F6973]",
                )}
              >
                {s.n}
              </div>
              <div className="mt-1.5 font-serif text-[14.5px] font-bold text-[#261715]">
                {s.title}
              </div>
              <div className="text-[11.5px] leading-snug text-[#695B58]">{s.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        <div className="col-span-7 min-h-0">
          <BrowserFrame
            src="/presentation/screenshots/live-login.webp"
            width={1440}
            height={900}
            alt="Study2Earn live sign-in screen"
            url="study2earn.vercel.app/login"
            badge="Live Portal"
            theme="light"
          />
        </div>
        <div
          {...revealProps(deck, 2)}
          className="col-span-5 flex flex-col justify-between gap-3 rounded-2xl border border-[#ECDCD8] bg-[#F2E7E3] p-5"
        >
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9E3B2E]">
              <Users className="size-3.5" /> Frictionless Onboarding
            </div>
            <h3 className="font-serif text-[18.5px] font-bold leading-snug text-[#261715]">
              Zero setup barrier for first-time students
            </h3>
            <ul className="mt-3 space-y-2.5 text-[12.5px] text-[#544542]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                <span>
                  Explore{" "}
                  <code className="rounded border border-[#ECDCD8] bg-white px-1">/library</code>,{" "}
                  <code className="rounded border border-[#ECDCD8] bg-white px-1">/exams</code>, and
                  AI Study preview before registering.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                <span>
                  Sign in via Email or <strong>Google OAuth 2.0 (PKCE)</strong> with an instant{" "}
                  <code className="rounded border border-[#ECDCD8] bg-white px-1">+50 XP</code>{" "}
                  welcome credit.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                <span>
                  Switch between <strong>English &amp; አማርኛ</strong> and 34 light/dark themes.
                </span>
              </li>
            </ul>
          </div>

          <div className="s2e-stats grid grid-cols-3 divide-x divide-[#ECDCD8] rounded-xl border border-[#ECDCD8] bg-white py-2 text-center">
            <div className="px-2">
              <div className="font-serif text-sm font-bold text-[#9E3B2E] s2e-deck-tabular">
                <CountText text="+50 XP" at={2} />
              </div>
              <div className="text-[10px] text-[#695B58]">Welcome bonus</div>
            </div>
            <div className="px-2">
              <div className="font-serif text-sm font-bold text-[#0F6973]">EN / አማ</div>
              <div className="text-[10px] text-[#695B58]">Bilingual UI</div>
            </div>
            <div className="px-2">
              <div className="font-serif text-sm font-bold text-[#A85D19]">PWA</div>
              <div className="text-[10px] text-[#695B58]">Installable</div>
            </div>
          </div>

          <div className="border-l-2 border-[#0F6973] bg-[#EFF7F8] px-3 py-2 text-[11px] leading-snug text-[#0B4D54]">
            <strong>Public Entry View:</strong> Shown at <code className="font-mono">/login</code>;
            signing in unlocks the student wallet, mistake notebook, and payout dashboard.
          </div>
        </div>
      </div>
    </SlideShell>
  );
}
