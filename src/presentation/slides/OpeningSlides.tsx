import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  ExternalLink,
  Layers,
  LayoutDashboard,
  Shield,
  Sparkles,
  Target,
  TrendingDown,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { useState } from "react";

import {
  BrowserFrame,
  SlideHeader,
  SlideShell,
  StatusBadge,
} from "@/components/presentation/SlidePrimitives";
import { PROJECT_LINKS, PROJECT_META } from "@/presentation/data/presentationContent";
import type { SlideMeta } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";

/* ── Slide 01 — Cover ─────────────────────────────────────────────────────── */
export function CoverSlide({ meta }: { meta: SlideMeta }) {
  const [view, setView] = useState<"dark" | "light">("dark");
  return (
    <SlideShell meta={meta} hideFooter>
      <div className="flex h-full flex-col justify-between py-2">
        <div className="flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-3">
            <img
              src="/brand/png/app-icon-192.png"
              alt="Study2Earn logo"
              className="size-11 rounded-xl shadow-lg shadow-[#155EEF]/30"
            />
            <div>
              <div className="text-xl font-extrabold leading-none tracking-tight text-white">
                Study<span className="text-[#FF8A00]">2</span>
                <span className="text-[#4D8EFF]">Earn</span>
              </div>
              <div className="mt-1 text-[11px] font-medium tracking-wide text-[#94A3B8]">
                {PROJECT_META.university} · Final Year Project
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-200">
              {PROJECT_META.edition}
            </span>
            <StatusBadge status="LIVE" theme="dark" label="Live Platform" />
          </div>
        </div>

        <div className="grid flex-1 grid-cols-12 items-center gap-10 py-6">
          <div className="col-span-7 flex flex-col items-start">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#155EEF]/40 bg-[#155EEF]/15 px-3.5 py-1 text-xs font-semibold text-blue-200">
              <Sparkles className="size-3.5 text-[#FF8A00]" />
              Ethiopian University Learning &amp; Exit-Exam Platform
            </div>

            <h1 className="text-[64px] font-black leading-[0.98] tracking-tight text-white">
              Study<span className="text-[#FF8A00]">2</span>
              <span className="bg-gradient-to-r from-[#4D8EFF] to-[#155EEF] bg-clip-text text-transparent">
                Earn
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-[24px] font-semibold leading-snug text-slate-100">
              AI-Powered Learning. Gamified Progress.{" "}
              <span className="text-[#FF8A00]">Real Opportunities.</span>
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <div className="rounded-xl border border-white/15 bg-[#111827] px-4 py-2.5">
                <div className="text-xl font-extrabold text-white s2e-deck-tabular">7,100</div>
                <div className="text-[11px] text-[#94A3B8]">Curated MCQs</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#111827] px-4 py-2.5">
                <div className="text-xl font-extrabold text-[#4D8EFF] s2e-deck-tabular">22</div>
                <div className="text-[11px] text-[#94A3B8]">Courses · 142 ch</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#111827] px-4 py-2.5">
                <div className="text-xl font-extrabold text-[#FF8A00] s2e-deck-tabular">43</div>
                <div className="text-[11px] text-[#94A3B8]">Cataloged Modules</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#111827] px-4 py-2.5">
                <div className="text-xl font-extrabold text-emerald-400 s2e-deck-tabular">26</div>
                <div className="text-[11px] text-[#94A3B8]">Admin Sections</div>
              </div>
            </div>
          </div>

          <div className="col-span-5 flex flex-col gap-3">
            <BrowserFrame
              src={
                view === "dark"
                  ? "/presentation/screenshots/hero-dark.webp"
                  : "/presentation/screenshots/live-home.webp"
              }
              alt="Study2Earn homepage preview"
              url="study2earn.vercel.app"
              badge={view === "dark" ? "Dark Mode" : "Live Capture"}
              theme="dark"
              className="aspect-[16/10] w-full"
            />
            <div className="flex items-center justify-between px-1">
              <div className="inline-flex rounded-lg border border-white/10 bg-[#111827] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setView("dark")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-semibold transition",
                    view === "dark" ? "bg-[#155EEF] text-white" : "text-[#94A3B8] hover:text-white",
                  )}
                >
                  Dark UI
                </button>
                <button
                  type="button"
                  onClick={() => setView("light")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-semibold transition",
                    view === "light"
                      ? "bg-[#155EEF] text-white"
                      : "text-[#94A3B8] hover:text-white",
                  )}
                >
                  Light Live
                </button>
              </div>
              <a
                href={PROJECT_LINKS.live}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4D8EFF] hover:text-white"
              >
                Open live site <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-3.5 text-[11px] text-[#94A3B8]">
          <span>
            Fitsum Enunu · Zinabu Tafese · Eshetu Abebaw — Advisor: {PROJECT_META.advisor}
          </span>
          <span className="font-mono text-slate-300">Use → / Space to advance · O for grid</span>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 02 — The Vision ────────────────────────────────────────────────── */
export function VisionSlide({ meta }: { meta: SlideMeta }) {
  const pillars = [
    {
      icon: Sparkles,
      title: "AI-Assisted Studying",
      desc: "Turn university PDFs, slide decks, and scans into structured notes, flashcards, quizzes, and guided Q&A.",
      accent: "bg-[#155EEF]/10 text-[#155EEF]",
    },
    {
      icon: ClipboardCheck,
      title: "Exit-Exam Readiness",
      desc: "Simulate timed MCQ assessments aligned with MoE freshman and department exit-exam structures.",
      accent: "bg-sky-500/10 text-sky-700",
    },
    {
      icon: Award,
      title: "Evidence-Backed Gamification",
      desc: "Use XP, streaks, milestones, badges, and leaderboards to sustain study consistency week after week.",
      accent: "bg-[#FF8A00]/12 text-[#D97706]",
    },
    {
      icon: Wallet,
      title: "Tangible Incentives",
      desc: "Connect server-verified learning effort to transparent ETB & USDT reward mechanisms with staff oversight.",
      accent: "bg-emerald-500/10 text-emerald-700",
    },
  ];

  return (
    <SlideShell meta={meta} bgClassName="bg-[#FFFFFF] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="The Vision"
        title="Reimagining How Ethiopian Students Prepare & Succeed"
        subtitle="Uniting AI study tools, structured exam practice, and verified incentives in one accessible web platform."
      />

      <div className="grid flex-1 grid-cols-12 items-center gap-8">
        <div className="col-span-5 flex flex-col justify-center">
          <div className="rounded-3xl bg-[#080D1D] p-7 text-white shadow-xl">
            <div className="mb-4 inline-flex size-10 items-center justify-center rounded-xl bg-[#155EEF] text-white">
              <Target className="size-5" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF8A00]">
              Core Mission
            </p>
            <p className="mt-3 text-[21px] font-bold leading-snug">
              Move university preparation from scattered, passive PDFs to{" "}
              <span className="text-[#4D8EFF]">measurable</span>,{" "}
              <span className="text-[#FF8A00]">engaging</span>, and server-verified mastery.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 text-[11px] text-slate-300">
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1">
                Free for students
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1">
                English &amp; Amharic
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1">
                Mobile browser + PWA
              </span>
            </div>
          </div>
          <p className="mt-3.5 text-[11px] text-slate-500">
            Literature context cited in report: Hamari et al. (2014) reviewed 24 empirical studies
            and reported positive engagement effects from gamification in most cases.
          </p>
        </div>

        <div className="col-span-7 grid grid-cols-2 gap-4">
          {pillars.map((p, idx) => (
            <div
              key={p.title}
              className="flex flex-col rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 transition hover:border-[#155EEF]/40 hover:bg-white hover:shadow-md"
            >
              <div className="mb-3 flex items-center justify-between">
                <div
                  className={cn(
                    "inline-flex size-10 items-center justify-center rounded-xl",
                    p.accent,
                  )}
                >
                  <p.icon className="size-5" />
                </div>
                <span className="font-mono text-xs font-bold text-slate-400">0{idx + 1}</span>
              </div>
              <h3 className="text-[16px] font-bold text-[#080D1D]">{p.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 03 — The Problem ───────────────────────────────────────────────── */
export function ProblemSlide({ meta }: { meta: SlideMeta }) {
  const problems = [
    {
      num: "01",
      title: "Fragmented Study Resources",
      detail:
        "Textbooks and notes circulate as unstructured PDFs on Telegram without version control, search, or tracking.",
      icon: BookOpen,
    },
    {
      num: "02",
      title: "No Timed Exam Simulation",
      detail:
        "Students lack chapter-level timed MCQ practice matching exit-exam pacing and pressure.",
      icon: ClipboardCheck,
    },
    {
      num: "03",
      title: "Low Sustained Motivation",
      detail:
        "Passive reading yields steep engagement drop-offs without instant feedback, milestones, or incentives.",
      icon: TrendingDown,
    },
    {
      num: "04",
      title: "Blind Spots & Zero Analytics",
      detail:
        "Students cannot measure topic mastery; advisors have no cohort-level view to intervene early.",
      icon: BarChart3,
    },
    {
      num: "05",
      title: "No Verified Reward Loop",
      detail:
        "High study effort carries no structured recognition, financial support, or peer accountability.",
      icon: Coins,
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="The Problem"
        title="High-Stakes Exams, Fragmented Preparation"
        subtitle="Separating cited national context from project observations gathered during interviews."
      />

      <div className="grid flex-1 grid-cols-12 items-stretch gap-6">
        <div className="col-span-4 flex flex-col justify-between rounded-2xl border border-[#FF8A00]/30 bg-gradient-to-b from-[#111827] to-[#0B1224] p-6">
          <div>
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#FF8A00]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF8A00]">
              Cited Report Context
            </div>
            <div className="mt-2 text-[52px] font-black leading-none text-[#FF8A00] s2e-deck-tabular">
              &gt;50%
            </div>
            <p className="mt-2 text-[14px] font-semibold leading-snug text-white">
              of final-year undergraduates reported failing early national exit exams
            </p>
            <p className="mt-1.5 text-[11px] text-[#94A3B8]">
              Source: Addis Fortune, Jul 2023 (cited in project report Ref. [16]).
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
            <div>
              <div className="text-2xl font-extrabold text-white s2e-deck-tabular">50%</div>
              <div className="text-[11px] text-[#94A3B8]">MoE Pass Mark</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#4D8EFF] s2e-deck-tabular">2× / yr</div>
              <div className="text-[11px] text-[#94A3B8]">Exam Sittings</div>
            </div>
            <div className="col-span-2 pt-1 text-[11px] leading-snug text-[#94A3B8]">
              Public universities grew from 2 (1991) to{" "}
              <strong className="text-slate-200">40+</strong> by 2024, exceeding{" "}
              <strong className="text-slate-200">800,000</strong> annual students.
            </div>
          </div>
        </div>

        <div className="col-span-8 flex flex-col justify-between gap-2.5">
          <div className="mb-0.5 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4D8EFF]">
              Project Observations · 15 Student, 5 Instructor &amp; 2 Registrar Interviews
            </span>
            <span className="rounded bg-white/5 px-2 py-0.5 text-[10px] text-[#94A3B8]">
              Self-reported field research
            </span>
          </div>
          {problems.map((p) => (
            <div
              key={p.num}
              className="flex items-center gap-4 rounded-xl border border-white/10 bg-[#111827]/85 px-4 py-3 transition hover:border-[#155EEF]/40"
            >
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 text-rose-400">
                <p.icon className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold text-[#FF8A00]">{p.num}</span>
                  <h3 className="text-[15px] font-bold text-white">{p.title}</h3>
                </div>
                <p className="mt-0.5 text-[12.5px] leading-snug text-[#94A3B8]">{p.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 04 — The Solution ──────────────────────────────────────────────── */
export function SolutionSlide({ meta }: { meta: SlideMeta }) {
  const rows = [
    {
      dim: "Study Materials",
      before: "Scattered printed books & Telegram PDFs",
      after: "Searchable library (43 cataloged · 19 bundled)",
    },
    {
      dim: "Personal Study Aids",
      before: "Manual highlighting & handwritten notes",
      after: "AI Study notes, flashcards, quizzes & tutor",
    },
    {
      dim: "Exam Practice",
      before: "Untimed paper sheets, self-graded",
      after: "Timed server-graded MCQs + mistake review",
    },
    {
      dim: "Progress Tracking",
      before: "No unified mastery or time logs",
      after: "Dashboard XP, reading time & chapter progress",
    },
    {
      dim: "Motivation Loop",
      before: "Intrinsic discipline only",
      after: "XP ledger, badges, referrals & leaderboards",
    },
    {
      dim: "Financial Rewards",
      before: "No structured incentive",
      after: "10 XP = 1 ETB (manual staff payout workflow)",
    },
    {
      dim: "Oversight & Trust",
      before: "No admin tools or audit trail",
      after: "26-section RBAC console + audit logs",
    },
  ];

  return (
    <SlideShell meta={meta} bgClassName="bg-[#F8FAFC] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="The Solution"
        title="From Informal Habits to One Integrated Platform"
        subtitle="Comparing the existing preparation landscape with Study2Earn's server-backed architecture."
      />

      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-12 border-b border-slate-200 bg-[#080D1D] px-6 py-3 text-[11px] font-bold uppercase tracking-[0.14em] text-white">
          <div className="col-span-3">Dimension</div>
          <div className="col-span-4 text-rose-300">Before · Informal Ecosystem</div>
          <div className="col-span-5 text-emerald-300">After · Study2Earn (Jan 2027)</div>
        </div>
        <div className="grid flex-1 grid-rows-7 divide-y divide-slate-100">
          {rows.map((r) => (
            <div key={r.dim} className="grid grid-cols-12 items-center px-6 py-2">
              <div className="col-span-3 text-[13.5px] font-bold text-[#080D1D]">{r.dim}</div>
              <div className="col-span-4 flex items-center gap-2 pr-3 text-[12.5px] text-slate-500">
                <XCircle className="size-4 shrink-0 text-rose-400" />
                <span>{r.before}</span>
              </div>
              <div className="col-span-5 flex items-center gap-2 text-[12.5px] font-semibold text-[#080D1D]">
                <CheckCircle2 className="size-4 shrink-0 text-[#155EEF]" />
                <span>{r.after}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
        <span>
          Evolution note: June 2026 prototype stored state in browser{" "}
          <code className="rounded bg-slate-200/70 px-1">localStorage</code>; replaced by PostgreSQL
          + server enforcement in the live build.
        </span>
        <span className="font-semibold text-[#155EEF]">Free to access · Server-verified</span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 05 — Platform Overview ─────────────────────────────────────────── */
export function PlatformOverviewSlide({ meta }: { meta: SlideMeta }) {
  const modules = [
    {
      icon: LayoutDashboard,
      title: "Student Dashboard",
      desc: "XP wallet, streak, reading time & quick actions",
      status: "LIVE" as const,
    },
    {
      icon: Sparkles,
      title: "AI Study Workspace",
      desc: "PDF/PPTX OCR, notes, flashcards, quiz & tutor",
      status: "LIVE" as const,
    },
    {
      icon: BookOpen,
      title: "Digital Library",
      desc: "43 cataloged modules · 19 bundled online",
      status: "PARTIAL" as const,
    },
    {
      icon: ClipboardCheck,
      title: "Mock & Exit Exams",
      desc: "7,100 MCQs · 23/142 open in Jan 2027 snapshot",
      status: "PARTIAL" as const,
    },
    {
      icon: Award,
      title: "XP & Achievements",
      desc: "Ledger, 6 certificates, 10 frames, leaderboard",
      status: "LIVE" as const,
    },
    {
      icon: Wallet,
      title: "Rewards & Payouts",
      desc: "15 banks + Telebirr + USDT (manual transfer)",
      status: "MANUAL" as const,
    },
    {
      icon: Shield,
      title: "Admin Console",
      desc: "26 RBAC sections · 8 roles · audit logs",
      status: "LIVE" as const,
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Platform Overview"
        title="Seven Integrated Modules Around One Core Engine"
        subtitle="Each module shares a unified identity, server-side permission layer, and append-only XP ledger."
      />

      <div className="grid flex-1 grid-cols-12 items-center gap-5">
        <div className="col-span-4 flex flex-col gap-3.5">
          {[modules[0], modules[6], modules[5]].map((m) => (
            <div
              key={m.title}
              className="rounded-2xl border border-white/10 bg-[#111827]/90 p-4 transition hover:border-[#155EEF]/50"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="inline-flex size-9 items-center justify-center rounded-xl bg-[#155EEF]/15 text-[#4D8EFF]">
                  <m.icon className="size-4.5" />
                </div>
                <StatusBadge
                  status={m.status}
                  theme="dark"
                  label={m.status}
                  className="px-2 py-0 text-[9px]"
                />
              </div>
              <h3 className="text-[15px] font-bold text-white">{m.title}</h3>
              <p className="mt-0.5 text-[12px] text-[#94A3B8]">{m.desc}</p>
            </div>
          ))}
        </div>

        <div className="col-span-4 flex flex-col items-center justify-center gap-4">
          <div className="relative flex size-52 flex-col items-center justify-center rounded-full border-2 border-[#155EEF]/50 bg-gradient-to-br from-[#155EEF]/25 via-[#111827] to-[#FF8A00]/20 p-6 text-center shadow-[0_0_60px_rgba(21,94,239,0.28)]">
            <img
              src="/brand/png/app-icon-192.png"
              alt="Study2Earn Core"
              className="mb-2.5 size-12 rounded-xl shadow-lg"
            />
            <div className="text-lg font-black text-white">Study2Earn Core</div>
            <div className="mt-1 text-[11px] font-medium text-blue-200">
              Auth · RBAC · XP Ledger · Postgres RLS
            </div>
          </div>
          <div className="w-full rounded-2xl border border-white/10 bg-[#111827]/80 p-3.5 text-center">
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-white">
              <Layers className="size-4 text-[#FF8A00]" />
              {modules[1].title}
              <StatusBadge
                status="LIVE"
                theme="dark"
                label="LIVE"
                className="px-1.5 py-0 text-[9px]"
              />
            </div>
            <p className="mt-1 text-[11.5px] text-[#94A3B8]">{modules[1].desc}</p>
          </div>
        </div>

        <div className="col-span-4 flex flex-col gap-3.5">
          {[modules[2], modules[3], modules[4]].map((m) => (
            <div
              key={m.title}
              className="rounded-2xl border border-white/10 bg-[#111827]/90 p-4 transition hover:border-[#FF8A00]/50"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="inline-flex size-9 items-center justify-center rounded-xl bg-[#FF8A00]/15 text-[#FF8A00]">
                  <m.icon className="size-4.5" />
                </div>
                <StatusBadge
                  status={m.status}
                  theme="dark"
                  label={m.status}
                  className="px-2 py-0 text-[9px]"
                />
              </div>
              <h3 className="text-[15px] font-bold text-white">{m.title}</h3>
              <p className="mt-0.5 text-[12px] text-[#94A3B8]">{m.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center gap-5 text-[11px] text-[#94A3B8]">
        <span>Plus: Bilingual EN/አማ UI</span>
        <span>·</span>
        <span>Past Exam Center (queue live, 0 published)</span>
        <span>·</span>
        <span>Blog &amp; Search</span>
        <span>·</span>
        <span>Broadcast Notifications</span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 06 — Student Experience ────────────────────────────────────────── */
export function StudentExperienceSlide({ meta }: { meta: SlideMeta }) {
  const steps = [
    { n: "01", title: "Access", desc: "Web or installable PWA" },
    { n: "02", title: "Sign In", desc: "Email / Google (+50 XP)" },
    { n: "03", title: "Dashboard", desc: "Wallet, streak & alerts" },
    { n: "04", title: "Pick Track", desc: "Library, AI, or Exams" },
    { n: "05", title: "Study", desc: "Read, notes, timed MCQs" },
    { n: "06", title: "Earn XP", desc: "Server-verified credits" },
    { n: "07", title: "Track", desc: "Mistakes & rank board" },
    { n: "08", title: "Redeem", desc: "Frames, certs, cashout" },
  ];

  return (
    <SlideShell meta={meta} bgClassName="bg-[#FFFFFF] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="Student Experience"
        title="End-to-End Student Journey in Eight Steps"
        subtitle="Designed for low-friction mobile and desktop access with bilingual English and Amharic interfaces."
      />

      <div className="mb-5 grid grid-cols-4 gap-3">
        {steps.map((s, i) => (
          <div
            key={s.n}
            className="relative flex items-start gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3"
          >
            <div
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-black text-white s2e-deck-tabular",
                i >= 5 ? "bg-[#FF8A00]" : "bg-[#155EEF]",
              )}
            >
              {s.n}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[13.5px] font-bold text-[#080D1D]">
                {s.title}
                {i < 7 && i !== 3 && <ArrowRight className="size-3 text-slate-300" />}
              </div>
              <div className="text-[11.5px] text-slate-600">{s.desc}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-5">
        <div className="col-span-7 min-h-0">
          <BrowserFrame
            src="/presentation/screenshots/live-login.webp"
            alt="Study2Earn live sign-in screen"
            url="study2earn.vercel.app/login"
            badge="Live Capture"
            theme="light"
            className="h-full w-full"
          />
        </div>
        <div className="col-span-5 flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#155EEF]">
              <Users className="size-3.5" /> Frictionless Onboarding
            </div>
            <h3 className="text-[18px] font-bold text-[#080D1D]">
              Zero setup barrier for first-time students
            </h3>
            <ul className="mt-3 space-y-2 text-[12.5px] text-slate-700">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <span>
                  Open <code className="rounded bg-slate-200/70 px-1">/library</code>,{" "}
                  <code className="rounded bg-slate-200/70 px-1">/exams</code>, and AI Study preview
                  before signing up.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <span>
                  Email + password or one-click <strong>Google OAuth 2.0 (PKCE)</strong> login with{" "}
                  <code className="rounded bg-slate-200/70 px-1">+50 XP</code> welcome credit.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>EN / አማ</strong> language toggle and 34 light/dark themes.
                </span>
              </li>
            </ul>
          </div>
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            <strong>Capture note:</strong> Authenticated{" "}
            <code className="font-mono">/dashboard</code> requires sign-in, so the live public{" "}
            <code className="font-mono">/login</code> screen is shown here.
          </div>
        </div>
      </div>
    </SlideShell>
  );
}
