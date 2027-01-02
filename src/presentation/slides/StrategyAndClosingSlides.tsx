import {
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Github,
  Globe,
  GraduationCap,
  Handshake,
  Languages,
  LineChart,
  Megaphone,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

import { Scene3D } from "@/components/presentation/Scene3D";
import { SlideHeader, SlideShell, StatusBadge } from "@/components/presentation/SlidePrimitives";
import { revealProps, useDeckMotion } from "@/components/presentation/deck-motion";
import {
  CHALLENGES_LESSONS,
  PARTNER_UNI_LOGOS,
  PROJECT_LINKS,
  PROJECT_META,
  PROJECT_TEAM,
  ROADMAP_PHASES,
  STAKEHOLDER_RECOMMENDATIONS,
} from "@/presentation/data/presentationContent";
import type { SlideMeta } from "@/presentation/data/slides";

/* ── Optional Standalone Reference: Business Model ────────────────────────── */
export function BusinessModelSlide({ meta }: { meta: SlideMeta }) {
  const existing = [
    {
      icon: GraduationCap,
      title: "Free for Students",
      desc: "Zero paywall on library reading, mock exams, or AI Study preview.",
    },
    {
      icon: Megaphone,
      title: "Sponsor Ads & AdSense Controls",
      desc: "Built in /admin with scheduling & impression tracking — 0 authorized ad sellers yet.",
    },
  ];
  const proposed = [
    {
      icon: Building2,
      title: "Institutional / University Licensing",
      desc: "Cohort analytics, orientation packs, and managed exam prep workspaces.",
    },
    {
      icon: Handshake,
      title: "Co-Sponsored Reward Pools",
      desc: "Banks, telecoms, or donors funding XP-to-ETB scholarship payout budgets.",
    },
    {
      icon: Sparkles,
      title: "Optional Premium Study Features",
      desc: "Higher AI generation quotas or paid-model access above the free tier.",
    },
    {
      icon: Wallet,
      title: "Verified Commercial Hosting",
      desc: "Requires paid Vercel & Supabase plans with automated backups before commercial launch.",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Business Model"
        title="Free Today — Sustainable Revenue Models Under Exploration"
        subtitle="Strict honesty: zero fabricated revenue, ARR, user counts, or profit projections."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
        <div className="col-span-5 flex flex-col justify-between rounded-3xl border border-[#ECDCD8] bg-white p-6 shadow-sm">
          <div>
            <StatusBadge status="LIVE" theme="light" label="Built in Platform Today" />
            <h3 className="mt-3 font-serif text-xl font-bold text-[#261715]">
              Current Monetization State
            </h3>
            <p className="mt-1.5 text-[13px] text-[#544542]">
              Study2Earn operates as an academic, free-tier project. Revenue infrastructure exists
              in code, but commercial revenue has not started.
            </p>
            <div className="mt-5 space-y-3">
              {existing.map((e) => (
                <div
                  key={e.title}
                  className="flex items-start gap-3 rounded-xl border border-[#ECDCD8] bg-[#F2E7E3] p-3.5"
                >
                  <div className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#9E3B2E]/10 text-[#9E3B2E]">
                    <e.icon className="size-4.5" />
                  </div>
                  <div>
                    <div className="text-[13.5px] font-bold text-[#261715]">{e.title}</div>
                    <div className="mt-0.5 text-[12px] text-[#544542]">{e.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11.5px] text-amber-950">
            <strong>Economic Reality (Report §1.5.3):</strong> No revenue stream has yet been
            demonstrated to cover the ETB 10,000/mo default payout cap or paid AI/cloud costs.
          </div>
        </div>

        <div className="col-span-7 flex flex-col rounded-3xl border border-[#DBA01E]/25 bg-[#201311] p-6 text-[#FAF0EE] shadow-xl">
          <div className="flex items-center justify-between">
            <StatusBadge status="PROPOSED" theme="dark" label="Proposed Future Models" />
            <span className="font-mono text-[10px] text-[#A49896]">Not yet validated</span>
          </div>
          <h3 className="mt-3 font-serif text-xl font-bold text-[#FAF0EE]">
            Candidate Pathways to Cover Payouts &amp; Scale
          </h3>
          <div className="mt-5 grid flex-1 grid-cols-2 gap-3.5">
            {proposed.map((p) => (
              <div
                key={p.title}
                className="flex flex-col rounded-2xl border border-[#FAF0EE]/10 bg-[#271917] p-4"
              >
                <div className="mb-2.5 inline-flex size-9 items-center justify-center rounded-xl bg-[#DBA01E]/15 text-[#DBA01E]">
                  <p.icon className="size-4.5" />
                </div>
                <div className="text-[14px] font-bold text-[#FAF0EE]">{p.title}</div>
                <p className="mt-1 text-[12px] leading-relaxed text-[#A49896]">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Optional Standalone Reference: Target Audience ───────────────────────── */
export function MarketAudienceSlide({ meta }: { meta: SlideMeta }) {
  const segments = [
    {
      icon: GraduationCap,
      title: "Freshman Students",
      desc: "Common, Natural & Social Science courses across Ethiopian public & private universities.",
      coverage: "16 courses · 5,100 MCQs",
    },
    {
      icon: CheckCircle2,
      title: "Exit-Exam Candidates",
      desc: "Final-year undergraduates preparing for Ethiopia's mandatory twice-yearly national exit exam.",
      coverage: "6 programs · 2,000 MCQs",
    },
    {
      icon: Building2,
      title: "Universities & Advisors",
      desc: "Faculty needing structured cohort progress metrics, weak-area visibility, and mock exams.",
      coverage: "Role-based admin console",
    },
    {
      icon: Users,
      title: "EdTech & Ecosystem Partners",
      desc: "Ministry of Education, financial institutions, and donors aligned with youth digital readiness.",
      coverage: "Partnership opportunity",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Audience & Market Context"
        title="Built for Ethiopian Higher Education at Scale"
        subtitle="Qualitative opportunity framed by cited report statistics — no unverified Study2Earn adoption claims."
      />

      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] px-5 py-3.5">
          <div className="font-serif text-3xl font-bold text-[#93C3CA] s2e-deck-tabular">40+</div>
          <div className="text-xs font-semibold text-[#FAF0EE]">Public Universities (2024)</div>
          <div className="text-[10.5px] text-[#A49896]">Up from 2 in 1991 · Report §1.1.1</div>
        </div>
        <div className="rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] px-5 py-3.5">
          <div className="font-serif text-3xl font-bold text-[#DBA01E] s2e-deck-tabular">
            &gt;800K
          </div>
          <div className="text-xs font-semibold text-[#FAF0EE]">Annual University Enrollment</div>
          <div className="text-[10.5px] text-[#A49896]">Cited context · Report §1.1.1</div>
        </div>
        <div className="rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] px-5 py-3.5">
          <div className="font-serif text-3xl font-bold text-emerald-400 s2e-deck-tabular">
            &gt;60%
          </div>
          <div className="text-xs font-semibold text-[#FAF0EE]">Est. Urban Smartphone Access</div>
          <div className="text-[10.5px] text-[#A49896]">Estimated context · Report §1.1.3</div>
        </div>
      </div>

      <div className="mb-4 grid flex-1 grid-cols-4 gap-3">
        {segments.map((s) => (
          <div
            key={s.title}
            className="flex flex-col justify-between rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-4"
          >
            <div>
              <div className="mb-3 inline-flex size-9 items-center justify-center rounded-xl bg-[#873226]/20 text-[#DE7A6A]">
                <s.icon className="size-4.5" />
              </div>
              <h3 className="text-[15px] font-bold text-[#FAF0EE]">{s.title}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#A49896]">{s.desc}</p>
            </div>
            <div className="mt-3 rounded-lg border border-[#FAF0EE]/10 bg-[#FAF0EE]/5 px-2.5 py-1 text-[10.5px] font-semibold text-[#DBA01E]">
              {s.coverage}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#FAF0EE]/12 bg-[#201311]/90 px-4 py-2.5">
        <div className="mb-2 flex items-center justify-between text-[10.5px]">
          <span className="font-bold uppercase tracking-wider text-[#E4D9D7]">
            Sample from 45 Seeded University Directory Entries (52 logo assets)
          </span>
          <span className="text-[#A49896]">Directory targets — not formal partnerships</span>
        </div>
        <div className="grid grid-cols-12 items-center gap-2">
          {PARTNER_UNI_LOGOS.map((u) => (
            <div
              key={u.name}
              className="flex flex-col items-center justify-center rounded-lg bg-white p-1.5"
              title={u.name}
            >
              <img src={u.src} alt={u.name} loading="lazy" className="size-7 object-contain" />
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Optional Standalone Reference: Development Roadmap ───────────────────── */
export function RoadmapSlide({ meta }: { meta: SlideMeta }) {
  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Development Roadmap"
        title="Grounded Milestones From Prototype to Long-Term Scale"
        subtitle="Status accurately tracks the live repository and January 2027 report revision."
      />

      <div className="grid min-h-0 flex-1 grid-cols-4 gap-4">
        {ROADMAP_PHASES.map((phase) => (
          <div key={phase.phase} className={`flex flex-col rounded-2xl border p-4 ${phase.bg}`}>
            <div className="mb-3 flex items-center justify-between">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider ${phase.badge}`}
              >
                {phase.phase}
              </span>
              <Clock className="size-4 opacity-50" />
            </div>
            <div className="mb-3 text-xs font-bold opacity-75">{phase.period}</div>
            <ul className="space-y-2.5">
              {phase.items.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-[12px] leading-snug font-medium"
                >
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: phase.color }}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-[#544542]">
        <span>
          History verified from report Table A.2: Jun–Jul 2026 (AI Study + PWA) → Sep–Oct 2026
          (Vercel + Exam Engine) → Dec 2026 (Supabase Postgres + RBAC Admin) → Jan 2027 (Live
          revision).
        </span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 24 — Challenges & Future Work (§6.1) ───────────────────────────── */
const CHALLENGE_ROWS = [
  {
    tag: CHALLENGES_LESSONS[0].tag,
    title: CHALLENGES_LESSONS[0].title,
    problem: "Client-side browser storage could be edited or forged in DevTools.",
    changed: "Postgres RLS, append-only atomic XP ledger, and server-side grading.",
  },
  {
    tag: CHALLENGES_LESSONS[1].tag,
    title: CHALLENGES_LESSONS[1].title,
    problem: "Single free-tier AI endpoints hit quota caps and network timeouts.",
    changed: "Three-provider failover chain paired with a Postgres retry queue.",
  },
  {
    tag: CHALLENGES_LESSONS[5].tag,
    title: CHALLENGES_LESSONS[5].title,
    problem: "Browser tab-switch alerts and clipboard traps can always be bypassed.",
    changed: "Server-enforced deadlines, stripped answer keys, and rate limits.",
  },
];

const CHALLENGE_MILESTONES = [
  { label: "Stability & Security", detail: "Resolve 3 test drift items & merge hardening branch" },
  { label: "Content Rollout", detail: "Subject-review & publish 119 draft chapter banks" },
  { label: "IT Exit Bank", detail: "Author & verify national IT exit-exam MCQs" },
  { label: "Scale & Rails", detail: "Commercial hosting backups & payment APIs" },
];

export function ChallengesSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Lessons, Impact & Strategic Recommendations · §1.7 & Ch. 6"
        title="Engineering Lessons, Stakeholder Impact & Pre-Launch Roadmap"
        subtitle="Synthesizing architectural lessons learned (§6.1) with national stakeholder recommendations (§1.7 & §6.2)."
      />

      <div className="flex min-h-0 flex-1 flex-col justify-between gap-3">
        {/* Top Compact Constraint -> Engineering Outcome Ledger */}
        <div className="overflow-hidden rounded-2xl border border-[#FAF0EE]/12 bg-[#201311]">
          <div className="grid grid-cols-12 gap-4 border-b border-[#FAF0EE]/10 bg-[#271917] px-5 py-2 text-[10px] font-bold uppercase tracking-[0.15em] text-[#DBA01E]">
            <div className="col-span-4">Engineering Lesson (§6.1)</div>
            <div className="col-span-4 text-[#EEA599]">Constraint Encountered</div>
            <div className="col-span-4 text-emerald-300">Architectural Resolution</div>
          </div>
          <div className="divide-y divide-[#FAF0EE]/10">
            {CHALLENGE_ROWS.map((r, idx) => (
              <div
                key={r.title}
                {...revealProps(deck, idx + 1)}
                className="grid grid-cols-12 items-center gap-4 px-5 py-2"
              >
                <div className="col-span-4 min-w-0">
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#DE7A6A]">
                    {r.tag} ·{" "}
                  </span>
                  <span className="font-serif text-[13.5px] font-bold text-[#FAF0EE]">
                    {r.title}
                  </span>
                </div>
                <p className="col-span-4 text-[11.5px] leading-snug text-[#A49896]">{r.problem}</p>
                <p className="col-span-4 text-[11.5px] font-medium leading-snug text-[#FAF0EE]">
                  {r.changed}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Middle: Stakeholder Significance & Thesis Recommendations (§1.7 & §6.2) */}
        <div {...revealProps(deck, 3)} className="grid grid-cols-3 gap-3.5">
          {STAKEHOLDER_RECOMMENDATIONS.map((s) => (
            <div
              key={s.audience}
              className="flex flex-col justify-between rounded-2xl border border-[#93C3CA]/20 bg-[#201311] p-3.5"
            >
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#93C3CA]">
                  {s.audience}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#CABEBC]">
                  <strong className="text-[#FAF0EE]">Significance:</strong> {s.significance}
                </p>
              </div>
              <p className="mt-2 border-t border-[#FAF0EE]/10 pt-2 text-[11px] leading-snug text-[#ECD96E]">
                <strong>Recommendation (§6.2):</strong> {s.recommendation}
              </p>
            </div>
          ))}
        </div>

        {/* Bottom Connected 4-Node Pre-Launch Priority Bar */}
        <div
          {...revealProps(deck, 4)}
          className="rounded-2xl border border-[#DBA01E]/25 bg-[#170D0C] px-5 py-3"
        >
          <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-[#DBA01E]">
            <span>Immediate Pre-Launch Priorities · Report §6.1.5</span>
            <span className="text-[#A49896]">Ordered Release Sequence</span>
          </div>
          <div className="s2e-timeline relative grid grid-cols-4 gap-4 [--dot:28px]">
            <div
              className="s2e-phone-hidden absolute left-8 right-8 top-3.5 h-[2px] bg-gradient-to-r from-[#DE7A6A] via-[#DBA01E] to-[#93C3CA] opacity-40"
              aria-hidden="true"
            />
            {CHALLENGE_MILESTONES.map((m, idx) => (
              <div key={m.label} className="relative">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-[#170D0C] bg-[#873226] font-mono text-[10px] font-bold text-white shadow-sm">
                  0{idx + 1}
                </div>
                <div className="mt-1.5 min-w-0">
                  <div className="font-serif text-[12.5px] font-bold leading-tight text-[#FAF0EE]">
                    {m.label}
                  </div>
                  <div className="text-[10.5px] leading-snug text-[#A49896]">{m.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Optional Standalone Reference: Future Vision ─────────────────────────── */
export function FutureVisionSlide({ meta }: { meta: SlideMeta }) {
  const opportunities = [
    {
      icon: Sparkles,
      title: "Personalized Weak-Area AI",
      desc: "Recommend targeted chapters & quizzes from real attempt history with student consent.",
    },
    {
      icon: GraduationCap,
      title: "Full Exit-Exam Coverage",
      desc: "Add Information Technology (IT) bank first, then expand to more national departments.",
    },
    {
      icon: Wallet,
      title: "Automated Payment Rails",
      desc: "Replace manual bank/Telebirr transfers with verified gateway integrations & compliance.",
    },
    {
      icon: Languages,
      title: "Native Amharic & Afan Oromo",
      desc: "Native-speaker review of Amharic strings plus full Afan Oromo localization.",
    },
    {
      icon: Smartphone,
      title: "Native Mobile Apps",
      desc: "Dedicated iOS and Android apps building beyond the current installable web app (PWA).",
    },
    {
      icon: LineChart,
      title: "Institutional Analytics & Live Boards",
      desc: "University LMS integration, advisor alerts, comprehension checks, and live leaderboards.",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Future Possibilities"
        title="Where Study2Earn Could Go Next"
        subtitle="All items below are explicitly future opportunities — none are presented as live today."
      />

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-4">
        {opportunities.map((o) => (
          <div
            key={o.title}
            className="flex flex-col rounded-2xl border border-dashed border-[#ECDCD8] bg-[#F2E7E3] p-5 transition hover:border-[#9E3B2E] hover:bg-white hover:shadow-md"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="inline-flex size-10 items-center justify-center rounded-xl bg-[#9E3B2E]/10 text-[#9E3B2E]">
                <o.icon className="size-5" />
              </div>
              <StatusBadge
                status="PLANNED"
                theme="light"
                label="Opportunity"
                className="text-[9.5px]"
              />
            </div>
            <h3 className="font-serif text-[16px] font-bold text-[#261715]">{o.title}</h3>
            <p className="mt-2 text-[12.5px] leading-relaxed text-[#544542]">{o.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-[#CBE1E4] bg-[#EFF7F8] px-4 py-2.5 text-[12px] text-[#0B4D54]">
        <strong>Immediate Pre-Launch Priorities (Report §6.1.5):</strong> Fix 3 failing test suites
        → merge reviewed security hardening branch → publish subject-reviewed exam banks → upgrade
        to commercial hosting with automated backups.
      </div>
    </SlideShell>
  );
}

/* ── Slide 25 — Closing ───────────────────────────────────────────────────── */
export function ClosingSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  return (
    <SlideShell meta={meta} hideFooter>
      <div className="s2e-closing flex h-full flex-col items-center justify-between py-5 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#DBA01E]/30 bg-[#201311] px-4 py-1.5 text-xs font-semibold text-[#ECD96E]">
          <span className="size-1.5 shrink-0 rounded-full bg-[#DBA01E]" />
          {PROJECT_META.university} · {PROJECT_META.college}
        </div>

        <div className="flex flex-col items-center">
          <div className="relative mb-5 flex items-center justify-center">
            <Scene3D
              kind="closing"
              label="Decorative 3D ring with three orbs around the Study2Earn logo"
              className="pointer-events-none absolute left-1/2 top-1/2 size-[220px] -translate-x-1/2 -translate-y-1/2 -z-10"
            />
            <img
              src="/brand/png/app-icon-192.png"
              alt="Study2Earn"
              className="size-20 rounded-2xl shadow-[0_0_60px_rgba(158,59,46,0.5)]"
            />
          </div>
          <h2 className="font-serif text-[64px] font-bold leading-none tracking-tight text-[#FAF0EE]">
            Study<span className="text-[#DBA01E]">2</span>
            <span className="bg-gradient-to-r from-[#EEA599] to-[#C05343] bg-clip-text text-transparent">
              Earn
            </span>
          </h2>
          <p className="mt-4 text-[22px] font-semibold text-[#FAF0EE]">
            Learn Smarter. Progress Further.{" "}
            <span className="text-[#DBA01E]">Unlock Opportunities.</span>
          </p>
          <p className="mt-3 max-w-3xl text-[14.5px] leading-relaxed text-[#A49896]">
            Study2Earn demonstrates that a gamified, server-backed platform can unite AI study
            assistance, timed exam practice, progress tracking, and transparent rewards in one
            accessible system.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
            <a
              href={PROJECT_LINKS.live}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C05343] to-[#873226] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#9E3B2E]/40 transition hover:brightness-110"
            >
              <Globe className="size-4" />
              study2earn.vercel.app
              <ExternalLink className="size-3.5" />
            </a>
            <a
              href={PROJECT_LINKS.github}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#FAF0EE]/20 bg-[#201311] px-6 py-3 text-sm font-bold text-[#FAF0EE] transition hover:border-[#DBA01E]/40 hover:bg-[#271917]"
            >
              <Github className="size-4" />
              fitsumhub/Study2Earn-backup
              <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>

        {/* Team Contributions Matrix (Report p. 3–4 / Table p. 10) */}
        <div
          {...revealProps(deck, 1)}
          className="w-full max-w-5xl border-t border-[#FAF0EE]/12 pt-4"
        >
          <div className="s2e-stack grid grid-cols-3 divide-x divide-[#FAF0EE]/12 text-left">
            {PROJECT_TEAM.map((m) => (
              <div key={m.name} className="px-4 py-1">
                <div className="font-serif text-[15px] font-bold text-[#FAF0EE]">{m.name}</div>
                <div className="text-[11px] font-bold text-[#DBA01E]">{m.role}</div>
                <div className="mt-1 text-[11px] leading-snug text-[#A49896]">
                  {m.contributions}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 text-center text-[11px] text-[#A49896]">
            Advisor: <strong className="text-[#FAF0EE]">{PROJECT_META.advisor}</strong> ·{" "}
            {PROJECT_META.departmentHead} · {PROJECT_META.originalYear} ·{" "}
            <strong className="text-[#93C3CA]">Questions &amp; Live Demo Welcome</strong>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}
