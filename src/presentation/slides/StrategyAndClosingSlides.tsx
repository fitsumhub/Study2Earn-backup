import {
  AlertCircle,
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

import { SlideHeader, SlideShell, StatusBadge } from "@/components/presentation/SlidePrimitives";
import {
  CHALLENGES_LESSONS,
  PARTNER_UNI_LOGOS,
  PROJECT_LINKS,
  PROJECT_META,
  PROJECT_TEAM,
  ROADMAP_PHASES,
} from "@/presentation/data/presentationContent";
import type { SlideMeta } from "@/presentation/data/slides";

/* ── Slide 20 — Business Model ────────────────────────────────────────────── */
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
    <SlideShell meta={meta} bgClassName="bg-[#F8FAFC] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="Business Model"
        title="Free Today — Sustainable Revenue Models Under Exploration"
        subtitle="Strict honesty: zero fabricated revenue, ARR, user counts, or profit projections."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
        {/* Existing built */}
        <div className="col-span-5 flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <StatusBadge status="LIVE" theme="light" label="Built in Platform Today" />
            <h3 className="mt-3 text-xl font-extrabold text-[#080D1D]">
              Current Monetization State
            </h3>
            <p className="mt-1.5 text-[13px] text-slate-600">
              Study2Earn operates as an academic, free-tier project. Revenue infrastructure exists
              in code, but commercial revenue has not started.
            </p>
            <div className="mt-5 space-y-3">
              {existing.map((e) => (
                <div
                  key={e.title}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5"
                >
                  <div className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#155EEF]/10 text-[#155EEF]">
                    <e.icon className="size-4.5" />
                  </div>
                  <div>
                    <div className="text-[13.5px] font-bold text-[#080D1D]">{e.title}</div>
                    <div className="mt-0.5 text-[12px] text-slate-600">{e.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11.5px] text-amber-900">
            <strong>Economic Reality (Report §1.5.3):</strong> No revenue stream has yet been
            demonstrated to cover the ETB 10,000/mo default payout cap or paid AI/cloud costs.
          </div>
        </div>

        {/* Proposed future */}
        <div className="col-span-7 flex flex-col rounded-3xl bg-[#080D1D] p-6 text-white shadow-xl">
          <div className="flex items-center justify-between">
            <StatusBadge status="PROPOSED" theme="dark" label="Proposed Future Models" />
            <span className="font-mono text-[10px] text-[#94A3B8]">Not yet validated</span>
          </div>
          <h3 className="mt-3 text-xl font-extrabold text-white">
            Candidate Pathways to Cover Payouts &amp; Scale
          </h3>
          <div className="mt-5 grid flex-1 grid-cols-2 gap-3.5">
            {proposed.map((p) => (
              <div
                key={p.title}
                className="flex flex-col rounded-2xl border border-white/10 bg-[#111827] p-4"
              >
                <div className="mb-2.5 inline-flex size-9 items-center justify-center rounded-xl bg-[#FF8A00]/15 text-[#FF8A00]">
                  <p.icon className="size-4.5" />
                </div>
                <div className="text-[14px] font-bold text-white">{p.title}</div>
                <p className="mt-1 text-[12px] leading-relaxed text-[#94A3B8]">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 21 — Target Audience & Market Opportunity ──────────────────────── */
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

      {/* Context strip */}
      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-white/10 bg-[#111827]/90 px-5 py-3.5">
          <div className="text-3xl font-black text-[#4D8EFF] s2e-deck-tabular">40+</div>
          <div className="text-xs font-semibold text-white">Public Universities (2024)</div>
          <div className="text-[10.5px] text-[#94A3B8]">Up from 2 in 1991 · Report §1.1.1</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#111827]/90 px-5 py-3.5">
          <div className="text-3xl font-black text-[#FF8A00] s2e-deck-tabular">&gt;800K</div>
          <div className="text-xs font-semibold text-white">Annual University Enrollment</div>
          <div className="text-[10.5px] text-[#94A3B8]">Cited context · Report §1.1.1</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#111827]/90 px-5 py-3.5">
          <div className="text-3xl font-black text-emerald-400 s2e-deck-tabular">&gt;60%</div>
          <div className="text-xs font-semibold text-white">Est. Urban Smartphone Access</div>
          <div className="text-[10.5px] text-[#94A3B8]">Estimated context · Report §1.1.3</div>
        </div>
      </div>

      {/* 4 Audience Segments */}
      <div className="mb-4 grid flex-1 grid-cols-4 gap-3">
        {segments.map((s) => (
          <div
            key={s.title}
            className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111827]/90 p-4"
          >
            <div>
              <div className="mb-3 inline-flex size-9 items-center justify-center rounded-xl bg-[#155EEF]/20 text-[#4D8EFF]">
                <s.icon className="size-4.5" />
              </div>
              <h3 className="text-[15px] font-bold text-white">{s.title}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#94A3B8]">{s.desc}</p>
            </div>
            <div className="mt-3 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[10.5px] font-semibold text-[#FF8A00]">
              {s.coverage}
            </div>
          </div>
        ))}
      </div>

      {/* University emblems strip (cataloged for directory, NOT claimed partnerships) */}
      <div className="rounded-2xl border border-white/10 bg-[#111827]/80 px-4 py-2.5">
        <div className="mb-2 flex items-center justify-between text-[10.5px]">
          <span className="font-bold uppercase tracking-wider text-slate-300">
            Sample from 45 Seeded University Directory Entries (52 logo assets)
          </span>
          <span className="text-[#94A3B8]">
            Directory targets — not formal adoption partnerships
          </span>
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

/* ── Slide 22 — Development Roadmap ───────────────────────────────────────── */
export function RoadmapSlide({ meta }: { meta: SlideMeta }) {
  return (
    <SlideShell meta={meta} bgClassName="bg-[#FFFFFF] s2e-deck-grid-light">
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

      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
        <span>
          History verified from report Table A.2: Jun–Jul 2026 (AI Study + PWA) → Sep–Oct 2026
          (Vercel + Exam Engine) → Dec 2026 (Supabase Postgres + RBAC Admin) → Jan 2027 (Live
          revision).
        </span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 23 — Challenges & Lessons ──────────────────────────────────────── */
export function ChallengesSlide({ meta }: { meta: SlideMeta }) {
  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Engineering Retrospective"
        title="Real Challenges & Technical Lessons Learned"
        subtitle="Candid takeaways documented during the June 2026 → January 2027 rebuild."
      />

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-4">
        {CHALLENGES_LESSONS.map((c, idx) => (
          <div
            key={c.title}
            className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111827]/90 p-5 transition hover:border-[#FF8A00]/45"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <span className="rounded-md bg-[#155EEF]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#4D8EFF]">
                  {c.tag}
                </span>
                <span className="font-mono text-xs font-bold text-[#FF8A00]">0{idx + 1}</span>
              </div>
              <h3 className="text-[16px] font-bold leading-snug text-white">{c.title}</h3>
              <p className="mt-2 text-[12.5px] leading-relaxed text-[#94A3B8]">{c.lesson}</p>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
              <AlertCircle className="size-3.5 text-[#FF8A00]" />
              <span>Documented in Jan 2027 revision</span>
            </div>
          </div>
        ))}
      </div>
    </SlideShell>
  );
}

/* ── Slide 24 — Future Vision ─────────────────────────────────────────────── */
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
    <SlideShell meta={meta} bgClassName="bg-[#FFFFFF] s2e-deck-grid-light">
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
            className="flex flex-col rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-5 transition hover:border-[#155EEF] hover:bg-white hover:shadow-md"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="inline-flex size-10 items-center justify-center rounded-xl bg-[#155EEF]/10 text-[#155EEF]">
                <o.icon className="size-5" />
              </div>
              <StatusBadge
                status="PLANNED"
                theme="light"
                label="Opportunity"
                className="text-[9.5px]"
              />
            </div>
            <h3 className="text-[16px] font-bold text-[#080D1D]">{o.title}</h3>
            <p className="mt-2 text-[12.5px] leading-relaxed text-slate-600">{o.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-[12px] text-blue-950">
        <strong>Immediate Pre-Launch Priorities (Report §6.1.5):</strong> Fix 3 failing test suites
        → merge reviewed security hardening branch → publish subject-reviewed exam banks → upgrade
        to commercial hosting with automated backups.
      </div>
    </SlideShell>
  );
}

/* ── Slide 25 — Closing ───────────────────────────────────────────────────── */
export function ClosingSlide({ meta }: { meta: SlideMeta }) {
  return (
    <SlideShell meta={meta} hideFooter>
      <div className="flex h-full flex-col items-center justify-between py-6 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-blue-200">
          {PROJECT_META.university} · {PROJECT_META.college}
        </div>

        <div className="flex flex-col items-center">
          <img
            src="/brand/png/app-icon-192.png"
            alt="Study2Earn"
            className="mb-6 size-20 rounded-2xl shadow-[0_0_60px_rgba(21,94,239,0.5)]"
          />
          <h2 className="text-[64px] font-black leading-none tracking-tight text-white">
            Study<span className="text-[#FF8A00]">2</span>
            <span className="bg-gradient-to-r from-[#4D8EFF] to-[#155EEF] bg-clip-text text-transparent">
              Earn
            </span>
          </h2>
          <p className="mt-5 text-[24px] font-semibold text-slate-100">
            Learn Smarter. Progress Further.{" "}
            <span className="text-[#FF8A00]">Unlock Opportunities.</span>
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <a
              href={PROJECT_LINKS.live}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#155EEF] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#155EEF]/30 transition hover:bg-[#1D4ED8]"
            >
              <Globe className="size-4" />
              study2earn.vercel.app
              <ExternalLink className="size-3.5" />
            </a>
            <a
              href={PROJECT_LINKS.github}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-[#111827] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10"
            >
              <Github className="size-4" />
              fitsumhub/Study2Earn-backup
              <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>

        {/* Team Credits */}
        <div className="w-full max-w-4xl border-t border-white/10 pt-5">
          <div className="grid grid-cols-3 gap-4">
            {PROJECT_TEAM.map((m) => (
              <div
                key={m.name}
                className="rounded-xl border border-white/10 bg-[#111827]/70 px-4 py-2.5"
              >
                <div className="text-sm font-bold text-white">{m.name}</div>
                <div className="mt-0.5 text-[11px] text-[#94A3B8]">{m.role}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 text-[11px] text-[#94A3B8]">
            Advisor: <strong className="text-slate-200">{PROJECT_META.advisor}</strong> ·{" "}
            {PROJECT_META.originalYear} · {PROJECT_META.edition} · Questions &amp; Live Demo Welcome
          </div>
        </div>
      </div>
    </SlideShell>
  );
}
