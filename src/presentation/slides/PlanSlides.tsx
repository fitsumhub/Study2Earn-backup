import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  Layers,
  Scale,
  ShieldCheck,
  Target,
  Wallet,
} from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";

import { SlideHeader, SlideShell, StatusBadge } from "@/components/presentation/SlidePrimitives";
import { straightLink, useLinkLines } from "@/components/presentation/deck-links";
import { resolveEffectiveTheme, useDeckTheme } from "@/components/presentation/deck-theme";
import {
  CountText,
  CountUp,
  drawProps,
  revealProps,
  useDeckMotion,
} from "@/components/presentation/deck-motion";
import {
  ACADEMIC_BUDGET_ITEMS,
  CHANGE_CASES_LIST,
  CRC_DOMAIN_CLASSES,
  FEASIBILITY_PILLARS,
} from "@/presentation/data/presentationContent";
import type { SlideMeta, VerificationStatus } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";

const isDark = (meta: SlideMeta) => meta.theme === "dark";

function EyebrowLabel({ meta, children }: { meta: SlideMeta; children: ReactNode }) {
  return (
    <div
      className={cn(
        "mb-2 text-[11px] font-bold uppercase tracking-[0.16em]",
        isDark(meta) ? "text-[#DBA01E]" : "text-[#9E3B2E]",
      )}
    >
      {children}
    </div>
  );
}

/* ── Slide 04 — Objectives (§1.3) ─────────────────────────────────────────── */
type ObjectiveDomain = "All" | "Learning" | "Exams" | "Economy" | "AI & RBAC";

interface SmartObjective {
  num: string;
  domain: Exclude<ObjectiveDomain, "All">;
  title: string;
  desc: string;
  status: VerificationStatus;
  kpi: string;
  proof: string;
  slideRef: string;
}

const SMART_OBJECTIVES: readonly SmartObjective[] = [
  {
    num: "01",
    domain: "Learning",
    title: "Track-Indexed Digital Library",
    desc: "Organize MoE modules with search, filters, and server-counted reading XP (50 XP / 30 min within daily cap).",
    status: "PARTIAL",
    kpi: "43 cataloged modules · 32 bundled PDFs",
    proof: "19 published live on /library with server reading timer.",
    slideRef: "Slide 16 · Digital Library",
  },
  {
    num: "02",
    domain: "Exams",
    title: "Timed Server-Graded Mock Exams",
    desc: "Deliver freshman & exit MCQs scored on the server via round(score/10) × 5 + 25 XP on first pass ≥60%.",
    status: "PARTIAL",
    kpi: "7,100 MCQs · 142 chapters · ≥60s min time",
    proof: "23 chapters open live; 119 queued for expert review.",
    slideRef: "Slides 17–18 · Exams & Bank",
  },
  {
    num: "03",
    domain: "Economy",
    title: "XP Ledger & Payout Workflow",
    desc: "Convert XP at 10 XP = 1 ETB for ETB 50–5,000 requests across 15 Ethiopian banks, Telebirr & Binance USDT.",
    status: "MANUAL",
    kpi: "ETB 50–5,000 · Idempotent Pending→Paid",
    proof: "Append-only xp_ledger + staff transfer TX reference.",
    slideRef: "Slides 20–21 · Economics & Payouts",
  },
  {
    num: "04",
    domain: "Economy",
    title: "Campus Referral Growth Tiers",
    desc: "Award +50 XP signup bonus, +100 XP inviter reward & cumulative milestone tiers at 3, 5, and 10 referrals.",
    status: "LIVE",
    kpi: "+50 / +100 XP + 3 / 5 / 10 tier bonuses",
    proof: "Active referral code tracking & server dedupe keys.",
    slideRef: "Slide 19 · Gamification",
  },
  {
    num: "05",
    domain: "Learning",
    title: "National Scholar Leaderboard",
    desc: "Rank verified study XP & reading hours with Top-3 scholar highlights and spending-proof lifetime rank protection.",
    status: "LIVE",
    kpi: "SUM(earned XP) · Protected after cash-out",
    proof: "Live Postgres-backed rankings & admin prize controls.",
    slideRef: "Slide 19 · Gamification",
  },
  {
    num: "06",
    domain: "AI & RBAC",
    title: "AI Document Study Workspace",
    desc: "Generate notes, SRS flashcards, quizzes & tutor chat with 7-provider free-first failover and Needs review checks.",
    status: "LIVE",
    kpi: "PDF/PPTX/DOCX/OCR · 3-provider router",
    proof: "Live /ai-study workspace with Postgres retry queue.",
    slideRef: "Slides 15 & 25 · AI Study",
  },
  {
    num: "07",
    domain: "AI & RBAC",
    title: "RBAC Governance & Quality Targets",
    desc: "Enforce 8 roles across 26 sections with audit logging, <3s initial load, strict TypeScript & automated QA suites.",
    status: "LIVE",
    kpi: "8 roles · 21 permissions · 20/21 CI suites",
    proof: "Server RBAC across 302 functions + audit trail.",
    slideRef: "Slides 22 & 28 · Admin & QA",
  },
];

const OBJECTIVE_FILTERS: readonly ObjectiveDomain[] = [
  "All",
  "Learning",
  "Exams",
  "Economy",
  "AI & RBAC",
];

export function ObjectivesSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const { themeId } = useDeckTheme();
  const effectiveTheme = resolveEffectiveTheme(themeId, meta.theme);

  const [domain, setDomain] = useState<ObjectiveDomain>("All");
  const [selectedNum, setSelectedNum] = useState<string | null>(null);

  const visible =
    domain === "All" ? SMART_OBJECTIVES : SMART_OBJECTIVES.filter((o) => o.domain === domain);
  const selected = SMART_OBJECTIVES.find((o) => o.num === selectedNum) ?? null;

  const liveCount = SMART_OBJECTIVES.filter((o) => o.status === "LIVE").length;
  const partialCount = SMART_OBJECTIVES.filter((o) => o.status === "PARTIAL").length;
  const manualCount = SMART_OBJECTIVES.filter((o) => o.status === "MANUAL").length;

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Project Objectives · §1.3"
        title="General Objective & Seven SMART Engineering Deliverables"
        subtitle="Filter by domain or click any SMART goal to inspect its KPI target, delivery status, and live proof."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-7">
        {/* Left Anchor: Switches between General Objective & Selected SMART Goal Deep-Dive */}
        <div
          {...revealProps(deck, 1)}
          className="relative col-span-5 flex flex-col justify-between overflow-hidden rounded-3xl border border-[#DBA01E]/25 bg-[#201311] p-6 text-[#FAF0EE] shadow-2xl"
        >
          <div className="s2e-tibeb-stripe absolute inset-x-0 top-0 h-1" aria-hidden="true" />

          {selected ? (
            <div className="flex h-full flex-col justify-between">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    data-no-advance
                    onClick={() => setSelectedNum(null)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#FAF0EE]/15 bg-[#FAF0EE]/8 px-2.5 py-1 text-[11px] font-semibold text-[#E4D9D7] transition hover:border-[#DBA01E]/45 hover:text-[#FAF0EE]"
                  >
                    <ArrowLeft className="size-3" />
                    General Objective
                  </button>
                  <StatusBadge
                    status={selected.status}
                    theme={themeId === "signature" ? "dark" : effectiveTheme}
                    label={selected.status}
                    className="text-[10px]"
                  />
                </div>

                <div className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#DBA01E]">
                  SMART Goal {selected.num} · {selected.domain} · §1.3.2
                </div>
                <h3 className="mt-1.5 font-serif text-[21px] font-bold leading-snug text-[#FAF0EE]">
                  {selected.title}
                </h3>
                <p className="mt-2.5 text-[13px] leading-relaxed text-[#E4D9D7]">{selected.desc}</p>

                <div className="mt-4 space-y-2.5 border-t border-[#FAF0EE]/12 pt-3.5">
                  <div className="rounded-xl border border-[#FAF0EE]/12 bg-[#170D0C] px-3.5 py-2.5">
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#DBA01E]">
                      Quantified Target KPI
                    </div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-[#FAF0EE]">
                      {selected.kpi}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#FAF0EE]/12 bg-[#170D0C] px-3.5 py-2.5">
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#93C3CA]">
                      Jan 2027 Verification Proof
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-[#E4D9D7]">{selected.proof}</div>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#FAF0EE]/12 pt-3 text-[11px]">
                <span className="text-[#A49896]">Deep-dive reference</span>
                <span className="font-mono font-bold text-[#DBA01E]">{selected.slideRef}</span>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="mb-3.5 inline-flex size-10 items-center justify-center rounded-xl bg-[#873226] text-white shadow-md shadow-[#9E3B2E]/40">
                  <Target className="size-5" />
                </div>
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#DBA01E]">
                  General Objective · §1.3.1
                </div>
                <p className="mt-2.5 font-serif text-[17.5px] font-semibold leading-snug text-[#FAF0EE]">
                  Develop and operate <span className="text-[#DE7A6A]">Study2Earn</span>, a
                  gamified, web-based study and examination platform giving Ethiopian university
                  students study resources, timed mock exams, AI-assisted study, progress tracking,
                  and XP-based cash rewards — while equipping staff to govern content, integrity,
                  and payouts.
                </p>
              </div>

              <div className="mt-4 space-y-3 border-t border-[#FAF0EE]/12 pt-3.5">
                {/* Honest Delivery Status Bar */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold">
                    <span className="uppercase tracking-[0.14em] text-[#CABEBC]">
                      Verified Delivery Snapshot
                    </span>
                    <span className="font-mono text-[#DBA01E] s2e-deck-tabular">
                      <CountText
                        text={`${liveCount} Live · ${partialCount} Partial · ${manualCount} Manual`}
                        at={1}
                      />
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#FAF0EE]/10">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${(liveCount / SMART_OBJECTIVES.length) * 100}%` }}
                    />
                    <div
                      className="h-full bg-[#DBA01E]"
                      style={{ width: `${(partialCount / SMART_OBJECTIVES.length) * 100}%` }}
                    />
                    <div
                      className="h-full bg-[#DE7A6A]"
                      style={{ width: `${(manualCount / SMART_OBJECTIVES.length) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="s2e-stats s2e-flush grid grid-cols-3 divide-x divide-[#FAF0EE]/12 pt-1 text-center">
                  <div className="px-2">
                    <div className="font-serif text-2xl font-bold text-[#DE7A6A] s2e-deck-tabular">
                      <CountText text="16 + 6" at={1} />
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-[#E4D9D7]">Freshman &amp; Exit</div>
                  </div>
                  <div className="px-2">
                    <div className="font-serif text-2xl font-bold text-[#DBA01E] s2e-deck-tabular">
                      <CountText text="7 Goals" at={1} />
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-[#E4D9D7]">SMART Spec</div>
                  </div>
                  <div className="px-2">
                    <div className="font-serif text-2xl font-bold text-[#93C3CA] s2e-deck-tabular">
                      <CountText text="8" at={1} />
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-[#E4D9D7]">RBAC Roles</div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right: Interactive Filter Tabs + Clickable SMART Specific Objectives */}
        <div className="col-span-7 flex min-h-0 flex-col justify-between">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Filter SMART objectives by domain"
            >
              {OBJECTIVE_FILTERS.map((f) => {
                const active = domain === f;
                const count =
                  f === "All"
                    ? SMART_OBJECTIVES.length
                    : SMART_OBJECTIVES.filter((o) => o.domain === f).length;
                return (
                  <button
                    key={f}
                    type="button"
                    role="tab"
                    data-no-advance
                    aria-selected={active}
                    onClick={() => {
                      setDomain(f);
                      if (selected && f !== "All" && selected.domain !== f) {
                        setSelectedNum(null);
                      }
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
                      active
                        ? "border-[#9E3B2E] bg-[#9E3B2E] text-white shadow-xs"
                        : "border-[#ECDCD8] bg-white text-[#544542] hover:border-[#9E3B2E]/50 hover:text-[#261715]",
                    )}
                  >
                    {f} <span className="font-mono text-[10px] opacity-85">({count})</span>
                  </button>
                );
              })}
            </div>
            <span className="text-[10.5px] font-medium text-[#695B58]">
              Click any goal to inspect KPI
            </span>
          </div>

          <div
            className={cn(
              "grid flex-1 gap-2.5 content-center",
              visible.length === 1 ? "grid-cols-1" : "grid-cols-2",
            )}
          >
            {visible.map((o, idx) => {
              const active = selectedNum === o.num;
              const spanFull =
                visible.length > 1 && visible.length % 2 === 1 && idx === visible.length - 1;
              return (
                <button
                  key={o.num}
                  type="button"
                  data-no-advance
                  onClick={() => setSelectedNum(active ? null : o.num)}
                  aria-pressed={active}
                  {...revealProps(deck, idx < 4 ? 1 : 2)}
                  className={cn(
                    "flex flex-col rounded-xl border p-2.5 text-left transition duration-150",
                    spanFull && "col-span-2",
                    active
                      ? "border-[#9E3B2E] bg-[#FEF5F3] ring-1 ring-[#9E3B2E]/40 shadow-sm"
                      : "border-[#ECDCD8] bg-white/90 hover:border-[#9E3B2E]/50 hover:bg-[#FEF5F3]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9E3B2E]">
                      Goal {o.num} · {o.domain}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-1.5 py-0 text-[8.5px] font-bold uppercase tracking-wide",
                        o.status === "LIVE"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : o.status === "PARTIAL"
                            ? "border-[#ECD96E] bg-[#FDFCEF] text-[#884918]"
                            : "border-[#F7CDC5] bg-[#FEF5F3] text-[#9E3B2E]",
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          o.status === "LIVE"
                            ? "bg-emerald-500"
                            : o.status === "PARTIAL"
                              ? "bg-[#D4961A]"
                              : "bg-[#9E3B2E]",
                        )}
                      />
                      {o.status}
                    </span>
                  </div>
                  <h3 className="mt-0.5 font-serif text-[13.5px] font-bold leading-snug text-[#261715]">
                    {o.title}
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#544542] line-clamp-2">
                    {o.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 05 — Feasibility, Legal Compliance & Budget (§1.5 & App. A.3) ──── */
export function FeasibilitySlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Feasibility, Compliance & Budget · §1.5 & App. A.3"
        title="Technically, Operationally, Economically & Legally Grounded"
        subtitle="Open-source software architecture aligned with Ethiopian regulatory instruments and a ETB 35,000 academic build budget."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        {/* Left: 4 Feasibility Dimensions */}
        <div className="col-span-7 grid grid-cols-2 gap-3.5">
          {FEASIBILITY_PILLARS.map((f, idx) => (
            <div
              key={f.dimension}
              {...revealProps(deck, idx < 2 ? 1 : 2)}
              className="flex flex-col justify-between rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-4"
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-serif text-[15.5px] font-bold text-[#FAF0EE]">
                    {f.dimension}
                  </span>
                  <span className="rounded-full bg-[#0F6973]/35 px-2 py-0.5 text-[10px] font-bold text-[#93C3CA]">
                    {f.tag}
                  </span>
                </div>
                <p className="text-[12px] leading-relaxed text-[#CABEBC]">{f.summary}</p>
              </div>
              <div className="mt-3 border-t border-[#FAF0EE]/10 pt-2 text-[10.5px] font-semibold text-[#DBA01E]">
                {f.highlight}
              </div>
            </div>
          ))}
        </div>

        {/* Right: Appendix A.3 Academic Budget Breakdown + Legal Instruments */}
        <div
          {...revealProps(deck, 3)}
          className="col-span-5 flex flex-col justify-between rounded-2xl border border-[#ECDCD8]/15 bg-[#170D0C] p-5"
        >
          <div>
            <div className="mb-2.5 flex items-center justify-between border-b border-[#FAF0EE]/10 pb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-[#DBA01E]">
                <Wallet className="size-3.5" /> Project Budget · Table 1.2 / App. A.3
              </span>
              <span className="font-mono text-xs font-extrabold text-[#FAF0EE] s2e-deck-tabular">
                <CountText text="35,000 ETB Total" at={3} />
              </span>
            </div>

            <div className="divide-y divide-[#FAF0EE]/10">
              {ACADEMIC_BUDGET_ITEMS.map((b) => (
                <div
                  key={b.item}
                  className="flex flex-nowrap items-center justify-between gap-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#FAF0EE]">{b.item}</div>
                    <div className="truncate text-[10.5px] text-[#A49896]">{b.desc}</div>
                  </div>
                  <span className="shrink-0 font-mono text-[11.5px] font-bold text-[#ECD96E] s2e-deck-tabular">
                    <CountText text={`${b.etb} ETB`} at={3} />
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 space-y-2 border-t border-[#FAF0EE]/10 pt-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#DE7A6A]/35 bg-[#873226]/18 px-3 py-2 text-[11px] leading-snug text-[#FAF0EE]">
              <Scale className="mt-0.5 size-4 shrink-0 text-[#EEA599]" />
              <span>
                <strong className="text-[#EEA599]">Compliance Framework (§1.5.4):</strong> NBE
                Directive No. <strong>FIS/01/2012</strong> (electronic payments) &amp; Ethiopia
                Computer Crime Proclamation No. <strong>958/2016</strong>.
              </span>
            </div>
            <p className="text-[10.5px] leading-snug text-[#A49896]">
              * Hosted currently on zero-cost academic tiers; institutional sponsorship or
              commercial licensing is required to sustain cash payouts long-term.
            </p>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 06 — Scope and Limitations (§1.6) ──────────────────────────────── */
export function ScopeSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const scopeGroups = [
    {
      title: "Accounts & Digital Library",
      detail:
        "Email & Google sign-in across 8 roles; 43 cataloged modules (32 bundled PDFs · 19 published live) with track search & reading XP.",
    },
    {
      title: "Examinations & Past Papers",
      detail:
        "7,100 hand-written MCQs across 16 freshman & 6 exit-exam programs (142 chapters), timed server grading, mistake notebook, and past-paper submissions.",
    },
    {
      title: "AI Study, Economy & Rewards",
      detail:
        "OCR + notes, flashcards, quizzes, and tutor; immutable XP ledger, referrals, certificates, frames, leaderboard, and 15-bank / Telebirr / USDT requests.",
    },
    {
      title: "Administration, Languages & Web App",
      detail:
        "26-section RBAC admin console, broadcasts, blog & search, English + Amharic UI, 34 themes, and installable PWA.",
    },
  ];

  const limitations = [
    {
      title: "Manual Payout Execution",
      detail:
        "Staff transfer bank, Telebirr, or Binance funds outside the app and record TX references; no payment gateway API yet.",
    },
    {
      title: "Partial Chapter Rollout & Missing IT Bank",
      detail:
        "23 of 142 chapters were open at revision pending subject-expert review, and an IT exit-exam bank is the top planned addition.",
    },
    {
      title: "AI Verification & Daily Cron Frequency",
      detail:
        "AI outputs require source checking; failed jobs retry once per day on the built-in cron unless triggered more often externally.",
    },
    {
      title: "Reading Attention, Anti-Cheat & Native Apps",
      detail:
        "Server counts reading duration without comprehension quizzes; browser anti-cheat only deters; web/PWA only (no native mobile or Afan Oromo yet).",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Scope and Limitations · §1.6"
        title="What Study2Earn Covers Today, and Its Current Boundaries"
        subtitle="Comparing delivered modules (§1.6.1) against documented operational limitations (§1.6.2)."
      />

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-6">
        {/* Left: Delivered Scope */}
        <div
          {...revealProps(deck, 1)}
          className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"
        >
          <div className="absolute inset-x-0 top-0 h-1 bg-emerald-600" aria-hidden="true" />
          <div className="flex items-center justify-between border-b border-[#ECDCD8] pb-3">
            <EyebrowLabel meta={meta}>Delivered Scope · §1.6.1 (13 Areas)</EyebrowLabel>
            <StatusBadge status="LIVE" theme="light" label="Built" className="text-[9.5px]" />
          </div>
          <div className="flex flex-1 flex-col justify-around divide-y divide-[#F2E7E3]">
            {scopeGroups.map((item) => (
              <div key={item.title} className="flex items-start gap-3 py-2.5 first:pt-2 last:pb-0">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                <div>
                  <div className="text-[14px] font-bold text-[#261715]">{item.title}</div>
                  <p className="mt-0.5 text-[12px] leading-snug text-[#544542]">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Limitations */}
        <div
          {...revealProps(deck, 2)}
          className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#ECD96E] bg-[#FDFCEF] p-5 shadow-sm"
        >
          <div className="absolute inset-x-0 top-0 h-1 bg-[#D4961A]" aria-hidden="true" />
          <div className="flex items-center justify-between border-b border-[#ECD96E]/60 pb-3">
            <span className="mb-0 text-[11px] font-bold uppercase tracking-[0.16em] text-[#884918]">
              Documented Limitations · §1.6.2
            </span>
            <StatusBadge
              status="PARTIAL"
              theme="light"
              label="Boundaries"
              className="text-[9.5px]"
            />
          </div>
          <div className="flex flex-1 flex-col justify-around divide-y divide-[#ECD96E]/45">
            {limitations.map((item) => (
              <div key={item.title} className="flex items-start gap-3 py-2.5 first:pt-2 last:pb-0">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#A85D19]" />
                <div>
                  <div className="text-[14px] font-bold text-[#261715]">{item.title}</div>
                  <p className="mt-0.5 text-[12px] leading-snug text-[#544542]">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#ECDCD8] pt-2.5 text-[11.5px] text-[#544542]">
        <span>
          <strong className="text-[#9E3B2E]">Target Boundary:</strong> Built for Ethiopian freshman
          common courses and national exit-exam readiness.
        </span>
        <span className="font-semibold text-[#0F6973]">
          Past-paper archive awaiting verified student &amp; staff submissions
        </span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 07 — Related Systems and the Gap (§1.4.1 & §2.1) ──────────────── */
export function RelatedSystemsSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const alternatives = [
    {
      category: "Global EdTech · §1.4.1",
      title: "Khan Academy, Duolingo & Coursera",
      desc: "Strong interactivity and gamification streaks, but zero alignment to Ethiopian MoE courses or local ETB incentives.",
      gap: "No Ethiopian MoE curriculum",
    },
    {
      category: "Informal Messaging · §2.1",
      title: "Telegram PDF Groups & Printed Handouts",
      desc: "Accessible across campuses, yet files circulate without versioning, searchability, progress tracking, or verification.",
      gap: "Unstructured & unsearchable",
    },
    {
      category: "Passive Practice · §1.4.1 & §2.1",
      title: "Informal MCQ Sites & Paper Sheets",
      desc: "Provide raw practice questions, but remain untimed, self-marked, and disconnected from mistake analytics or rewards.",
      gap: "No server timing or audit trail",
    },
  ];

  const bridges = [
    {
      title: "MoE Curriculum Library",
      desc: "43 track-indexed modules & inline reader with server-tracked reading blocks.",
      stat: "43 titles · +50 XP/30m",
    },
    {
      title: "Server-Timed Exam Arena",
      desc: "7,100 MCQs across 22 courses with deadline checks, autosave & mistake review.",
      stat: "142 chapters · ≥60% pass",
    },
    {
      title: "AI Document Workspace",
      desc: "OCR + notes, flashcards, quizzes, and tutor grounded in uploaded slides & PDFs.",
      stat: "Multi-format · Failover",
    },
    {
      title: "Verified XP & Staff Audit",
      desc: "Immutable ledger (10 XP = 1 ETB), anti-cheat shields & 26-section RBAC console.",
      stat: "8 roles · Audit trail",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Related Systems and the Gap · §1.4.1 & §2.1"
        title="Existing Platforms Leave a Clear Curriculum & Verification Gap"
        subtitle="Five platforms analyzed in Chapter 1 alongside traditional study methods from Chapter 2."
      />

      {/* Top Benchmark Matrix */}
      <div
        {...revealProps(deck, 1)}
        className="grid grid-cols-3 divide-x divide-[#FAF0EE]/10 rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] shadow-sm"
      >
        {alternatives.map((a) => (
          <div key={a.title} className="flex flex-col justify-between p-5">
            <div>
              <EyebrowLabel meta={meta}>{a.category}</EyebrowLabel>
              <h3 className="font-serif text-[16px] font-bold text-[#FAF0EE]">{a.title}</h3>
              <p className="mt-1.5 text-[12.5px] leading-snug text-[#CABEBC]">{a.desc}</p>
            </div>
            <div className="mt-3.5 inline-flex w-fit rounded-md border border-[#DE7A6A]/35 bg-[#C05343]/20 px-2.5 py-0.5 text-[10.5px] font-bold text-[#EEA599]">
              Gap: {a.gap}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Teal/Terracotta Unified Anchor */}
      <div
        {...revealProps(deck, 2)}
        className="relative mt-4 flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-[#93C3CA]/25 bg-[#170D0C] p-5 text-[#FAF0EE] shadow-xl"
      >
        <div className="s2e-tibeb-stripe absolute inset-x-0 top-0 h-[3px]" aria-hidden="true" />
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#93C3CA]">
            The Gap Study2Earn Bridges
          </span>
          <span className="text-[11px] text-[#CABEBC]">
            One integrated workspace replacing scattered tools (Table 2.1)
          </span>
        </div>

        <div className="s2e-stack s2e-flush grid flex-1 grid-cols-4 divide-x divide-[#FAF0EE]/10 pt-2">
          {bridges.map((b, i) => (
            <div
              key={b.title}
              className={cn(
                "flex flex-col justify-between py-2",
                i === 0 ? "pr-4" : i === 3 ? "pl-4" : "px-4",
              )}
            >
              <div>
                <div className="mb-1 font-mono text-[10.5px] font-bold text-[#DE7A6A]">
                  0{i + 1}
                </div>
                <div className="font-serif text-[15px] font-bold text-[#FAF0EE]">{b.title}</div>
                <div className="mt-1.5 text-[12px] leading-snug text-[#A49896]">{b.desc}</div>
              </div>
              <div className="mt-2 w-fit rounded bg-[#0F6973]/35 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#93C3CA]">
                {b.stat}
              </div>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 08 — Methodology (§1.4 & App. A.1–A.2) ─────────────────────────── */
export function MethodologySlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const interviews = [
    { n: "15", label: "Freshman Students", note: "AAU · BDU · DBU" },
    { n: "5", label: "Instructors", note: "Assessment trends" },
    { n: "2", label: "Registrars", note: "Pass rate context" },
  ];
  const methods = [
    {
      title: "Document Analysis",
      desc: "Reviewed 16 freshman MoE syllabi, exit-exam competencies, and NBE digital payment directives.",
    },
    {
      title: "Semi-Structured Interviews",
      desc: "22 participants identified fragmented PDFs, missing timed practice, and incentive gaps.",
    },
    {
      title: "Competitive Benchmarking",
      desc: "Evaluated Khan Academy, Duolingo, Coursera, a Telegram group, and an informal MCQ site.",
    },
  ];
  const timeline = [
    { when: "Sprints 1–2 (Wks 1–4)", what: "Auth, Routing, Library & Timed MCQ Exam Engine" },
    { when: "Sprints 3–5 (Wks 5–10)", what: "XP Wallet, Referrals, Admin & 66 Manual QA Tests" },
    { when: "Jun–Oct 2026", what: "AI Study Multi-Provider, PWA, CI Suites & 7,100 MCQs" },
    { when: "Dec 2026 – Jan 2027", what: "Supabase Postgres 17, Google OAuth PKCE & RBAC" },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Methodology & Work Plan · §1.4 & App. A"
        title="OOAD + Agile Iterative Build, Grounded in Field Interviews"
        subtitle="Requirements from 22 interviews & document analysis; 5-sprint core expanded cleanly into the Jan 2027 system."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        {/* Left: Data Collection Ledger */}
        <div
          {...revealProps(deck, 1)}
          className="s2e-flow-gap col-span-5 flex flex-col justify-between rounded-2xl border border-[#ECDCD8] bg-white p-5 shadow-sm"
        >
          <div>
            <EyebrowLabel meta={meta}>Data Collection · §1.4.1 (22 Participants)</EyebrowLabel>
            <div className="s2e-stats s2e-flush grid grid-cols-3 divide-x divide-[#ECDCD8] border-y border-[#ECDCD8] py-3 text-center">
              {interviews.map((i) => (
                <div key={i.label} className="px-2">
                  <div className="font-serif text-[30px] font-bold leading-none text-[#9E3B2E] s2e-deck-tabular">
                    <CountText text={String(i.n)} at={1} />
                  </div>
                  <div className="mt-1 text-[11px] font-bold text-[#261715]">{i.label}</div>
                  <div className="text-[9.5px] text-[#695B58]">{i.note}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#F2E7E3]">
            {methods.map((m) => (
              <div key={m.title} className="py-2.5 first:pt-1 last:pb-1">
                <div className="text-[12.5px] font-bold text-[#0F6973]">{m.title}</div>
                <div className="mt-0.5 text-[11.5px] leading-snug text-[#544542]">{m.desc}</div>
              </div>
            ))}
          </div>

          <p className="border-l-2 border-[#D4961A] bg-[#FDFCEF] px-3 py-1.5 text-[11px] text-[#3F1F09]">
            Field interviews defined problem requirements; they are not a post-release evaluation.
          </p>
        </div>

        {/* Right: OOAD + Agile + Connected 4-Node Timeline Track */}
        <div
          {...revealProps(deck, 2)}
          className="col-span-7 flex flex-col justify-around gap-4 rounded-2xl border border-[#ECDCD8] bg-white p-6 shadow-sm"
        >
          <div>
            <EyebrowLabel meta={meta}>Development Model · §1.4.2 &amp; §1.4.3</EyebrowLabel>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-r-xl border-l-2 border-[#9E3B2E] bg-[#FEF5F3] px-4 py-3">
                <div className="text-[13.5px] font-extrabold text-[#261715]">
                  Object-Oriented (OOAD + UML)
                </div>
                <p className="mt-1 text-[12px] leading-snug text-[#544542]">
                  Domain entities (<code className="font-mono">User</code>,{" "}
                  <code className="font-mono">ExamAttempt</code>,{" "}
                  <code className="font-mono">XpLedgerEntry</code>,{" "}
                  <code className="font-mono">Withdrawal</code>) modeled across CRC cards, class,
                  sequence, and ER diagrams.
                </p>
              </div>
              <div className="rounded-r-xl border-l-2 border-[#0F6973] bg-[#EFF7F8] px-4 py-3">
                <div className="text-[13.5px] font-extrabold text-[#0B4D54]">
                  Agile Iterative Model (5 Sprints)
                </div>
                <p className="mt-1 text-[12px] leading-snug text-[#544542]">
                  Five 2-week prototype sprints (Weeks 1–10) followed by Jun 2026 → Jan 2027
                  iterations migrating off browser state onto PostgreSQL &amp; RBAC.
                </p>
              </div>
            </div>
          </div>

          <div className="border-t border-[#ECDCD8] pt-4">
            <EyebrowLabel meta={meta}>Build Work Plan · Appendix A.1–A.2</EyebrowLabel>
            <div className="relative mt-4">
              <div
                className="s2e-phone-hidden absolute left-4 right-4 top-4 h-[2px] bg-gradient-to-r from-[#9E3B2E] via-[#DBA01E] to-[#0F6973] opacity-55"
                aria-hidden="true"
              />
              <ol className="s2e-timeline relative grid grid-cols-4 gap-3 [--dot:32px]">
                {timeline.map((t, idx) => (
                  <li key={t.when} className="flex flex-col">
                    <div className="flex size-8 items-center justify-center rounded-full border-2 border-white bg-[#873226] font-mono text-xs font-bold text-white shadow-sm">
                      0{idx + 1}
                    </div>
                    <div className="mt-2 text-[11px] font-bold text-[#9E3B2E]">{t.when}</div>
                    <div className="mt-1 text-[11.5px] leading-snug text-[#544542]">{t.what}</div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 09 — Requirements (Tables 2.2 & 2.3) ──────────────────────────── */
export function RequirementsSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const functional = [
    {
      ids: "FR-01 – FR-03",
      title: "Accounts & Auth",
      desc: "Registration with university/dept, email & Google OAuth sessions, and email password reset.",
    },
    {
      ids: "FR-04 – FR-05",
      title: "Library & Reading XP",
      desc: "Track-organized books with search/filters and server-counted +50 XP per 30 min (daily cap).",
    },
    {
      ids: "FR-06 – FR-09",
      title: "Timed Exams & Past Papers",
      desc: "22 courses + model exams, hidden answer keys until submit, first-pass XP (≥60%), and past papers.",
    },
    {
      ids: "FR-10 – FR-11",
      title: "AI Study & Tutor",
      desc: "Generate notes, flashcards, and quizzes from uploaded docs plus rate-limited AI tutoring.",
    },
    {
      ids: "FR-12 – FR-17",
      title: "XP Ledger & Withdrawals",
      desc: "Unique ledger entries, frames, referrals, ETB 50–5,000 requests, single refunds, self-approval block.",
    },
    {
      ids: "FR-18 – FR-24",
      title: "Leaderboards & Staff RBAC",
      desc: "Period rankings, server-verified certificates, content/moderation tools, announcements & audit log.",
    },
  ];

  const nonFunctional = [
    {
      cat: "Performance",
      metric: "< 3s initial load · < 1s exam grading · < 500ms library search (Table 2.3)",
    },
    {
      cat: "Usability",
      metric: "< 5 min to first exam · EN/አማ UI · 640–1280px breakpoints · WCAG 2.1",
    },
    {
      cat: "Reliability",
      metric: "PostgreSQL multi-device persistence · AI provider failover + retry queue",
    },
    {
      cat: "Security",
      metric: "Server RBAC on every call · HttpOnly cookies · atomic locks · Proc. 958/2016",
    },
    {
      cat: "Maintainability",
      metric: "Zero-error TypeScript strict check · < 300-line guideline · 97 test scripts",
    },
    {
      cat: "Compatibility",
      metric: "Current Chrome, Firefox, Safari, and Microsoft Edge browsers",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Requirements Specification · Tables 2.2 & 2.3"
        title="24 Functional Requirements and 14 Quality Targets"
        subtitle="Chapter 2 specifications governing student workflows, money integrity, and engineering quality."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        {/* Left: Dark Specification Ledger Table */}
        <div
          {...revealProps(deck, 1)}
          className="col-span-7 flex flex-col overflow-hidden rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-[#FAF0EE]/10 bg-[#170D0C] px-5 py-2.5 text-[#FAF0EE]">
            <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#DBA01E]">
              Functional Specification · FR-01 to FR-24
            </span>
            <span className="rounded-full bg-[#873226] px-2.5 py-0.5 text-[10px] font-bold text-white">
              6 Areas · Table 2.2
            </span>
          </div>

          <div className="grid flex-1 grid-rows-6 divide-y divide-[#FAF0EE]/10">
            {functional.map((f, idx) => (
              <div
                key={f.ids}
                className={cn(
                  "grid grid-cols-12 items-center gap-3 px-5 py-2",
                  idx % 2 === 1 && "bg-[#FAF0EE]/[0.02]",
                )}
              >
                <div className="col-span-3">
                  <span className="inline-block rounded border border-[#DE7A6A]/30 bg-[#C05343]/20 px-2 py-0.5 font-mono text-[10px] font-bold text-[#EEA599]">
                    {f.ids}
                  </span>
                </div>
                <div className="col-span-3 font-serif text-[13px] font-bold text-[#FAF0EE]">
                  {f.title}
                </div>
                <p className="col-span-6 text-[11.5px] leading-snug text-[#CABEBC]">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Structured NFR Checklist */}
        <div
          {...revealProps(deck, 2)}
          className="col-span-5 flex flex-col justify-between rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-5"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#FAF0EE]/10 pb-2.5">
            <EyebrowLabel meta={meta}>Quality Targets · Table 2.3</EyebrowLabel>
            <span className="rounded-full bg-[#0F6973]/35 px-2.5 py-0.5 text-[10px] font-bold text-[#93C3CA]">
              14 NFRs
            </span>
          </div>
          <div className="flex flex-1 flex-col justify-between divide-y divide-[#FAF0EE]/10">
            {nonFunctional.map((nf) => (
              <div key={nf.cat} className="flex items-start gap-3 py-2.5 first:pt-1 last:pb-1">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#DBA01E]" />
                <div>
                  <div className="text-[12.5px] font-bold text-[#FAF0EE]">{nf.cat}</div>
                  <div className="mt-0.5 text-[11.5px] leading-snug text-[#A49896]">
                    {nf.metric}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 10 — OOAD Domain Model, CRC & Change Cases (§2.3–2.5) ─────────── */
export function OOADDomainSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Object-Oriented Analysis · §2.3–2.5"
        title="CRC Domain Model & Validated Architecture Change Cases"
        subtitle="Decoupled domain objects allowed high-likelihood Change Cases (CC-01–CC-07) to ship without UI rewrites."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        {/* Left: CRC Abstractions (Tables 2.6 / Fig 2.3) */}
        <div
          {...revealProps(deck, 1)}
          className="col-span-7 flex flex-col justify-between rounded-2xl border border-[#ECDCD8] bg-white p-5 shadow-sm"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#ECDCD8] pb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-[#9E3B2E]">
              <Layers className="size-3.5" /> Core CRC Domain Classes (§2.3 &amp; Fig. 2.3)
            </span>
            <span className="rounded bg-[#EFF7F8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0F6973]">
              8 Core Abstractions
            </span>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-x-5 gap-y-2.5">
            {CRC_DOMAIN_CLASSES.map((c) => (
              <div
                key={c.name}
                className="flex flex-col justify-between border-l-2 border-[#0F6973]/45 pl-3 py-0.5"
              >
                <div>
                  <div className="font-mono text-[12px] font-extrabold text-[#261715]">
                    {c.name}
                  </div>
                  <div className="text-[11px] leading-snug text-[#544542]">{c.role}</div>
                </div>
                <div className="mt-0.5 text-[9.5px] font-semibold text-[#9E3B2E]">
                  Collaborators: {c.links}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Change Cases Validation Matrix (Section 2.5 Table 2.7) */}
        <div
          {...revealProps(deck, 2)}
          className="col-span-5 flex flex-col justify-between rounded-2xl border border-[#DBA01E]/25 bg-[#201311] p-5 text-[#FAF0EE] shadow-xl"
        >
          <div>
            <div className="mb-3 flex items-center justify-between border-b border-[#FAF0EE]/10 pb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-[#DBA01E]">
                <GitBranch className="size-3.5" /> Change Cases · §2.5 Table 2.7
              </span>
              <span className="text-[10px] font-semibold text-[#93C3CA]">June 2026 → Jan 2027</span>
            </div>

            <div className="divide-y divide-[#FAF0EE]/10">
              {CHANGE_CASES_LIST.map((cc) => {
                const done = cc.state.startsWith("Delivered");
                return (
                  <div key={cc.id} className="py-2 first:pt-0.5 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#DBA01E]">
                        {cc.id} · {cc.likelihood} likelihood
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0 text-[9.5px] font-bold",
                          done
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-[#0F6973]/35 text-[#93C3CA]",
                        )}
                      >
                        {cc.state}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-[#E4D9D7]">
                      {cc.change}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-2 rounded-xl border border-[#FAF0EE]/12 bg-[#170D0C] px-3 py-2 text-[10.5px] leading-snug text-[#CABEBC]">
            Abstracted store &amp; service modules enabled seamless prototype-to-PostgreSQL
            migration with zero UI rewrites.
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 11 — Use Case Diagram (Figure 2.1, Report p. 35) ───────────────── */
type UseCaseTone = "student" | "include" | "extend" | "staff";

const STUDENT_CASES = [
  "Browse library & blog",
  "View exams & past papers",
  "Register / sign in",
  "Read books",
  "Take mock exam",
  "Study with AI",
  "Redeem rewards & withdraw",
  "Invite friends, certificates & papers",
];

/**
 * Cases that extend, or are included by, a student case. `row` is the top row of the card in the
 * 16-row grid, level with its base case where possible, so most lines run straight across.
 */
const LINKED_CASES: { kind: "include" | "extend"; text: string; base: string; row: number }[] = [
  { kind: "extend", text: "Sign in with Google", base: "Register / sign in", row: 3 },
  { kind: "extend", text: "Reset password via Email", base: "Register / sign in", row: 5 },
  { kind: "include", text: "Grade exam on server", base: "Take mock exam", row: 9 },
  { kind: "include", text: "Generate notes & quiz", base: "Study with AI", row: 11 },
  { kind: "extend", text: "Ask AI tutor", base: "Study with AI", row: 13 },
  { kind: "include", text: "Check XP balance", base: "Redeem rewards & withdraw", row: 15 },
];

const STAFF_CASES = [
  "Manage books & exams",
  "Review past papers",
  "Moderate comments",
  "Approve & pay funds",
  "Broadcast & cohorts",
  "AI keys & audit logs",
];
const SUPERADMIN_CASE = "Superadmin: manage roles & switches";
/** The frame that holds the six staff cases. */
const STAFF_GROUP = "staff-cases";

/** Systems outside the boundary, each level with the case it connects to. */
const SERVICES: { name: string; row: number }[] = [
  { name: "Google OAuth", row: 3 },
  { name: "Email Service", row: 5 },
  { name: "AI Providers", row: 13 },
];

/** What stays lit when an actor or service is picked, and the sentence under the diagram. */
const ACTOR_FOCUS: Record<string, { nodes: string[]; note: string }> = {
  Guest: {
    nodes: ["Browse library & blog", "View exams & past papers"],
    note: "browses public content without an account.",
  },
  Student: {
    nodes: ["Guest", ...STUDENT_CASES, ...LINKED_CASES.map((c) => c.text)],
    note: "inherits guest access, and signs in for exams, reading XP, AI Study, referrals and payouts.",
  },
  "Google OAuth": {
    nodes: ["Sign in with Google", "Register / sign in"],
    note: "an optional way to sign in.",
  },
  "Email Service": {
    nodes: ["Reset password via Email", "Register / sign in"],
    note: "delivers the password reset.",
  },
  "AI Providers": {
    nodes: ["Ask AI tutor", "Study with AI"],
    note: "external models behind the AI tutor.",
  },
  "Staff Roles": {
    nodes: [STAFF_GROUP, ...STAFF_CASES],
    note: "govern academics, moderation and payouts, each within its own role.",
  },
  Superadmin: {
    nodes: ["Staff Roles", STAFF_GROUP, ...STAFF_CASES, SUPERADMIN_CASE],
    note: "inherits every staff case, and assigns the roles.",
  },
};

/**
 * Every line joins the two boxes it names. UML arrows: an included or extending case points at the
 * case it belongs to (include: base → included, extend: extension → base). Actors and outside
 * systems use plain lines.
 */
const USE_CASE_LINKS: {
  at: number;
  tone: UseCaseTone;
  dashed?: boolean;
  arrow?: boolean;
  pairs: [from: string, to: string][];
}[] = [
  {
    at: 2,
    tone: "student",
    pairs: STUDENT_CASES.map((c, i): [string, string] => [i < 2 ? "Guest" : "Student", c]),
  },
  {
    at: 2,
    tone: "include",
    dashed: true,
    arrow: true,
    pairs: LINKED_CASES.filter((c) => c.kind === "include").map((c): [string, string] => [
      c.base,
      c.text,
    ]),
  },
  {
    at: 2,
    tone: "extend",
    dashed: true,
    arrow: true,
    pairs: LINKED_CASES.filter((c) => c.kind === "extend").map((c): [string, string] => [
      c.text,
      c.base,
    ]),
  },
  {
    at: 3,
    tone: "extend",
    pairs: [
      ["Google OAuth", "Sign in with Google"],
      ["Email Service", "Reset password via Email"],
      ["AI Providers", "Ask AI tutor"],
    ],
  },
  {
    at: 3,
    tone: "staff",
    pairs: [
      ["Staff Roles", STAFF_GROUP],
      ["Superadmin", SUPERADMIN_CASE],
    ],
  },
];

function UseCaseActor({
  label,
  sub,
  tone,
  state,
  onSelect,
}: {
  label: string;
  sub: string;
  tone: UseCaseTone;
  state: (node: string) => string | undefined;
  onSelect: (node: string) => void;
}) {
  const current = state(label);
  return (
    <button
      type="button"
      className="s2e-uc-actor"
      data-tone={tone}
      data-state={current}
      aria-pressed={current === "selected"}
      title="Show only this actor's paths"
      onClick={() => onSelect(label)}
    >
      {/* The figure is an HTML box, so the line helper can measure it. SVG has no offsetWidth. */}
      <span className="s2e-uc-figure" data-node={label}>
        <svg viewBox="0 0 34 46" aria-hidden="true">
          <circle cx="17" cy="8" r="6" />
          <path d="M17 14V29M5 19.5H29M17 29L7.5 44M17 29L26.5 44" />
        </svg>
      </span>
      <span className="s2e-uc-name">
        <strong>{label}</strong>
        <small>{sub}</small>
      </span>
    </button>
  );
}

export function UseCaseSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const diagramRef = useRef<HTMLDivElement>(null);
  const markerId = useId().replace(/[^\w-]/g, "");
  const [selected, setSelected] = useState<string | null>(null);
  useLinkLines(diagramRef, straightLink);

  const focus = selected ? ACTOR_FOCUS[selected] : undefined;
  const isLit = (node: string) => !focus || node === selected || focus.nodes.includes(node);
  const stateOf = (node: string) =>
    node === selected ? "selected" : isLit(node) ? undefined : "dim";
  const select = (node: string) => setSelected((now) => (now === node ? null : node));

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Use Case Diagram · Figure 2.1"
        title="System Actors, Boundary, and Role Inheritance"
        subtitle="UML Use Case overview from Chapter 2 with explicit actor associations and «include» / «extend» links."
      />

      <div ref={diagramRef} className="s2e-uc">
        <svg className="s2e-uc-lines s2e-stage-only" aria-hidden="true">
          <defs>
            {(["include", "extend"] as const).map((tone) => (
              <marker
                key={tone}
                id={`${markerId}-${tone}`}
                data-tone={tone}
                viewBox="0 0 12 12"
                refX="10.5"
                refY="6"
                markerWidth="12"
                markerHeight="12"
                markerUnits="userSpaceOnUse"
                orient="auto"
              >
                <path d="M2 1.5L10.5 6L2 10.5" fill="none" />
              </marker>
            ))}
          </defs>
          {USE_CASE_LINKS.map(({ at, tone, dashed, arrow, pairs }) => (
            <g
              key={`${tone}-${at}-${pairs[0][0]}`}
              data-tone={tone}
              strokeDasharray={dashed ? "6 4" : undefined}
              {...(dashed ? { ...drawProps(deck, at), "data-draw": "wipe" } : {})}
            >
              {pairs.map(([from, to]) => (
                <g
                  key={`${from}|${to}`}
                  data-state={focus ? (isLit(from) && isLit(to) ? "lit" : "dim") : undefined}
                >
                  <path
                    data-from={from}
                    data-to={to}
                    markerEnd={arrow ? `url(#${markerId}-${tone})` : undefined}
                    {...(dashed ? {} : drawProps(deck, at))}
                  />
                </g>
              ))}
            </g>
          ))}
        </svg>

        {/* Primary actors */}
        <div {...revealProps(deck, 1)} className="s2e-uc-side s2e-uc-primary">
          <UseCaseActor
            label="Guest"
            sub="Unauthenticated"
            tone="student"
            state={stateOf}
            onSelect={select}
          />
          <span className="s2e-uc-inherits" data-tone="student">
            <span aria-hidden="true">▲</span>
            inherits
          </span>
          <UseCaseActor
            label="Student"
            sub="Signed-in learner"
            tone="student"
            state={stateOf}
            onSelect={select}
          />
        </div>

        {/* System boundary */}
        <div {...revealProps(deck, 2)} className="s2e-uc-boundary">
          <div className="s2e-uc-core">
            <div className="s2e-uc-heading">Study2Earn System Boundary</div>
            <div className="s2e-uc-cases">
              {STUDENT_CASES.map((text, i) => (
                <div
                  key={text}
                  data-node={text}
                  data-tone="student"
                  data-state={stateOf(text)}
                  className="s2e-uc-case"
                  style={{ gridArea: `${i * 2 + 1} / 1 / span 2` }}
                >
                  {text}
                </div>
              ))}
              {LINKED_CASES.map(({ kind, text, base, row }) => (
                <div
                  key={text}
                  data-node={text}
                  data-tone={kind}
                  data-state={stateOf(text)}
                  className="s2e-uc-case"
                  style={{ gridArea: `${row} / 2 / span 2` }}
                >
                  <em>«{kind}»</em>
                  <span>
                    {text}
                    <small className="s2e-flow-only">
                      {kind === "include" ? "part of" : "option of"} {base}
                    </small>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="s2e-uc-admin">
            <div className="s2e-uc-heading" data-tone="staff">
              Administration &amp; Moderation
            </div>
            <div data-node={STAFF_GROUP} data-state={stateOf(STAFF_GROUP)} className="s2e-uc-group">
              {STAFF_CASES.map((text) => (
                <div key={text} data-tone="staff" className="s2e-uc-case">
                  {text}
                </div>
              ))}
            </div>
            <div
              data-node={SUPERADMIN_CASE}
              data-tone="staff"
              data-state={stateOf(SUPERADMIN_CASE)}
              className="s2e-uc-case s2e-uc-strong"
            >
              {SUPERADMIN_CASE}
            </div>
          </div>
        </div>

        {/* Outside systems and staff */}
        <div {...revealProps(deck, 3)} className="s2e-uc-side s2e-uc-external">
          <div className="s2e-uc-core">
            <div className="s2e-uc-heading">External systems</div>
            <div className="s2e-uc-cases">
              {SERVICES.map(({ name, row }) => (
                <button
                  key={name}
                  type="button"
                  data-node={name}
                  data-tone="extend"
                  data-state={stateOf(name)}
                  aria-pressed={selected === name}
                  title="Show only this system's paths"
                  onClick={() => select(name)}
                  className="s2e-uc-service"
                  style={{ gridArea: `${row} / 1 / span 2` }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="s2e-uc-admin">
            <UseCaseActor
              label="Staff Roles"
              sub="Scoped RBAC"
              tone="staff"
              state={stateOf}
              onSelect={select}
            />
            <span className="s2e-uc-inherits" data-tone="staff">
              <span aria-hidden="true">▲</span>
              inherits
            </span>
            <UseCaseActor
              label="Superadmin"
              sub="Role switches"
              tone="staff"
              state={stateOf}
              onSelect={select}
            />
          </div>
        </div>
      </div>

      <div className="s2e-uc-footer">
        <div aria-live="polite">
          {focus ? (
            <span>
              <strong>{selected}</strong> {focus.note}
            </span>
          ) : (
            <>
              <span data-tone="student">Guest &amp; Student</span>
              <span data-tone="include">«include» Server checks</span>
              <span data-tone="extend">«extend» Optional / External</span>
              <span data-tone="staff">Staff &amp; Superadmin</span>
            </>
          )}
        </div>
        {focus ? (
          <button type="button" onClick={() => setSelected(null)}>
            Show all actors
          </button>
        ) : (
          <span>Detail diagrams: Figures 2.2–2.12 in report</span>
        )}
      </div>
    </SlideShell>
  );
}

/* ── Slide 28 — Testing and User Evaluation (Chapter 4 & 6) ───────────────── */
const REPORT_PASSED = 39;
const REPORT_TOTAL = 42;
const REPORT_CATEGORIES = [
  { name: "Accounts and access", passed: 6, total: 6 },
  { name: "Examinations", passed: 5, total: 5 },
  { name: "Money and payouts", passed: 1, total: 1 },
  { name: "AI Study and services", passed: 20, total: 20 },
  { name: "Content, search and themes", passed: 7, total: 7 },
] as const;

const NEXT_STEPS = [
  { title: "Browser E2E checks", note: "Automate Playwright flows across auth, exams & payouts" },
  { title: "Live AI smoke checks", note: "Validate Gemini/Groq/OpenRouter quota latency" },
  { title: "Campus pilot cohort", note: "Collect real student & advisor usability outcomes" },
] as const;

export function TestingSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const passedShare = (REPORT_PASSED / REPORT_TOTAL) * 100;

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Testing and Evaluation · Chapter 4 & 6"
        title="39 of 42 Automated Report Suites Pass (20 of 21 Current CI)"
        subtitle="Distinguishing current PostgreSQL automated tests from June 2026 prototype manual checks prior to campus trials."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-7">
        {/* Left: Pass Rate & Visual Category Bars */}
        <div
          {...revealProps(deck, 1)}
          className="col-span-7 flex flex-col justify-between gap-3 rounded-2xl border border-[#ECDCD8] bg-white p-6 shadow-sm"
        >
          <div>
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="font-serif text-[50px] font-bold leading-none text-[#9E3B2E] s2e-deck-tabular">
                  <CountUp
                    to={REPORT_PASSED}
                    at={1}
                    format={(n) => `${Math.round(n)} / ${REPORT_TOTAL}`}
                  />
                </div>
                <p className="mt-1.5 text-[13px] font-semibold text-[#261715]">
                  39 passed, 3 assertion drift failures reported in §4.5
                </p>
              </div>
              <div className="flex gap-2.5 text-right">
                <div className="rounded-xl border border-[#ECDCD8] bg-[#F2E7E3] px-3 py-2">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#695B58]">
                    Repo CI
                  </div>
                  <div className="font-serif text-[18px] font-bold text-[#0F6973] s2e-deck-tabular">
                    <CountText text="20 / 21" at={1} />
                  </div>
                </div>
                <div className="rounded-xl border border-[#ECDCD8] bg-[#F2E7E3] px-3 py-2">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#695B58]">
                    RBAC Guards
                  </div>
                  <div className="font-serif text-[18px] font-bold text-[#9E3B2E] s2e-deck-tabular">
                    <CountText text="51 / 52" at={1} />
                  </div>
                </div>
              </div>
            </div>

            <div
              role="img"
              aria-label="Bar: 39 passed in crimson and 3 failed in gold"
              className="mt-3.5 flex h-3 w-full overflow-hidden rounded-full bg-[#F2E7E3]"
            >
              <div className="h-full bg-[#9E3B2E]" style={{ width: `${passedShare}%` }} />
              <div className="h-full bg-[#DBA01E]" style={{ width: `${100 - passedShare}%` }} />
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[#544542]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#261715]">
                <span className="size-2 rounded-full bg-[#9E3B2E]" /> 39 Passing suites
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#884918]">
                <span className="size-2 rounded-full bg-[#DBA01E]" /> 3 Drift items (frame, shields,
                comment)
              </span>
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-evenly border-t border-[#F2E7E3] pt-2">
            {REPORT_CATEGORIES.map((c) => {
              const pct = Math.round((c.passed / c.total) * 100);
              return (
                <div key={c.name} className="space-y-1 py-0.5">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-semibold text-[#261715]">{c.name}</span>
                    <span className="font-mono font-bold text-[#9E3B2E] s2e-deck-tabular">
                      <CountText text={`${c.passed} / ${c.total}`} at={1} />
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F2E7E3]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#9E3B2E] to-[#DBA01E]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[#ECDCD8] pt-2 text-[10.5px] text-[#695B58]">
            <strong>Historical context (Table 4.4):</strong> The June 2026 UI prototype passed 66/66
            manual cases, superseded by today&apos;s server &amp; PGlite test suite.
          </div>
        </div>

        {/* Right: Espresso Honesty Disclosure & Pre-Launch Validation Track */}
        <div
          {...revealProps(deck, 2)}
          className="s2e-flow-gap relative col-span-5 flex flex-col justify-between overflow-hidden rounded-2xl border border-[#DBA01E]/25 bg-[#201311] p-6 text-[#FAF0EE] shadow-xl"
        >
          <div className="s2e-tibeb-stripe absolute inset-x-0 top-0 h-[3px]" aria-hidden="true" />

          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#DBA01E]/35 bg-[#DBA01E]/12 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#ECD96E]">
              <FlaskConical className="size-3.5" /> Evaluation Honesty Note
            </div>
            <h3 className="font-serif text-[21px] font-bold leading-snug text-[#FAF0EE]">
              No live student trial completed yet
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-[#A49896]">
              Verification covers automated unit/integration checks across 97 repo scripts; no
              unverified adoption or score-gain metrics are claimed prior to campus deployment.
            </p>
          </div>

          <div className="border-t border-[#FAF0EE]/12 pt-4">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#DBA01E]">
              Next Validation Milestones (§6.2.3)
            </div>
            <ol className="space-y-3">
              {NEXT_STEPS.map((step, i) => (
                <li key={step.title} className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#873226] font-mono text-[11px] font-bold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <div className="text-[13.5px] font-bold text-[#FAF0EE]">{step.title}</div>
                    <div className="text-[11.5px] text-[#A49896]">{step.note}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}
