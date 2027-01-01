import {
  AlertTriangle,
  ArrowRight,
  Award,
  Check,
  Coins,
  Flame,
  Gift,
  Lock,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { BrowserFrame, SlideHeader, SlideShell } from "@/components/presentation/SlidePrimitives";
import {
  ADMIN_SECTION_GROUPS,
  ECONOMY_RULES,
  EXAM_XP_CURVE,
  RBAC_ROLES_INFO,
  SECTION_PERMISSIONS,
  SUPPORTED_PAYOUT_CHANNELS,
} from "@/presentation/data/presentationContent";
import type { SlideMeta } from "@/presentation/data/slides";
import { roleCan, type Role } from "@/lib/platform/constants";
import type { AdminSection } from "@/lib/admin-types";
import { cn } from "@/lib/utils";

/* ── Slide 11 — Gamification & XP System ──────────────────────────────────── */
export function GamificationSlide({ meta }: { meta: SlideMeta }) {
  const earningSources = [
    {
      icon: Gift,
      label: "Welcome Bonus",
      value: `+${ECONOMY_RULES.welcomeXp} XP`,
      note: "Once on signup",
    },
    {
      icon: Flame,
      label: "Verified Reading",
      value: `+${ECONOMY_RULES.readingXp} XP`,
      note: `Per ${ECONOMY_RULES.readingMinutes} min (daily cap)`,
    },
    { icon: Award, label: "Chapter Exam Pass", value: "55–75 XP", note: "First pass ≥60% & ≥60s" },
    {
      icon: Users,
      label: "Campus Referrals",
      value: `+${ECONOMY_RULES.referralCompleteXp} / +${ECONOMY_RULES.referralFriendBonus} XP`,
      note: "Inviter / Friend (+50 signup)",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Gamification & XP Engine"
        title="Turning Daily Study Effort Into Measurable Progress"
        subtitle="Every XP rule below is imported directly from src/lib/business-rules.ts and referral-data.ts."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
        {/* Left Earning Sources + Milestones */}
        <div className="col-span-6 flex flex-col justify-between gap-3">
          <div className="grid grid-cols-2 gap-3">
            {earningSources.map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/10 bg-[#111827]/90 p-4">
                <div className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-[#FF8A00]/15 text-[#FF8A00]">
                  <s.icon className="size-4.5" />
                </div>
                <div className="text-[20px] font-extrabold text-white s2e-deck-tabular">
                  {s.value}
                </div>
                <div className="mt-0.5 text-[13px] font-semibold text-blue-200">{s.label}</div>
                <div className="mt-0.5 text-[11px] text-[#94A3B8]">{s.note}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#111827]/90 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#4D8EFF]">
                Referral Milestone Tiers
              </span>
              <span className="text-[11px] text-[#94A3B8]">Verified source</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {ECONOMY_RULES.referralTiers.map((t) => (
                <div
                  key={t.count}
                  className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-center"
                >
                  <div className="text-lg font-black text-[#FF8A00] s2e-deck-tabular">
                    {t.count}
                  </div>
                  <div className="text-[10px] font-semibold text-white">refs</div>
                  <div className="mt-1 text-[10px] text-[#94A3B8]">
                    {t.xpBonus > 0 ? `+${t.xpBonus} XP` : "Badge"}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-white/10 bg-[#111827]/80 p-3">
              <div className="text-xl font-black text-white s2e-deck-tabular">
                {ECONOMY_RULES.certificateCount}
              </div>
              <div className="text-[11px] text-[#94A3B8]">Certificates</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#111827]/80 p-3">
              <div className="text-xl font-black text-white s2e-deck-tabular">
                {ECONOMY_RULES.frameCount}
              </div>
              <div className="text-[11px] text-[#94A3B8]">Profile Frames</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#111827]/80 p-3">
              <div className="text-xl font-black text-[#4D8EFF] s2e-deck-tabular">
                {ECONOMY_RULES.seededUniversities}
              </div>
              <div className="text-[11px] text-[#94A3B8]">Seeded Unis</div>
            </div>
          </div>
        </div>

        {/* Right XP Curve Chart + Leaderboard Note */}
        <div className="col-span-6 flex min-h-0 flex-col justify-between gap-3">
          <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-[#111827]/90 p-5">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-bold text-white">First-Pass Exam XP Curve</span>
              <code className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-[#FF8A00]">
                round(score/10) × 5 + 25
              </code>
            </div>
            <p className="mb-3 text-[11.5px] text-[#94A3B8]">
              Retakes, rushed submissions (&lt;60s), and scores below 60% pay 0 XP.
            </p>
            <div className="min-h-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={EXAM_XP_CURVE}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="score"
                    tick={{ fontSize: 12, fill: "#CBD5E1", fontWeight: 600 }}
                  />
                  <YAxis domain={[0, 90]} tick={{ fontSize: 11, fill: "#94A3B8" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: 10,
                      color: "#fff",
                      fontSize: 12,
                    }}
                    formatter={(v: number) => [
                      `${v} XP (${(v / 10).toFixed(1)} ETB eq.)`,
                      "First Pass",
                    ]}
                  />
                  <Bar dataKey="xp" fill="#FF8A00" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-[#155EEF]/35 bg-[#155EEF]/12 p-4">
            <Trophy className="size-8 shrink-0 text-[#FF8A00]" />
            <div>
              <div className="text-[13.5px] font-bold text-white">
                Weekly, Monthly, Yearly &amp; University Leaderboards
              </div>
              <p className="text-[11.5px] text-blue-100/80">
                Rankings count earned XP only — spending or withdrawing XP{" "}
                <strong>never lowers</strong> a student&apos;s rank. Prizes shown in UI are labeled
                as examples until announced.
              </p>
            </div>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 12 — Rewards & Earning Opportunities ───────────────────────────── */
export function RewardsSlide({ meta }: { meta: SlideMeta }) {
  const [xp, setXp] = useState(1000);
  const etb = xp / ECONOMY_RULES.xpPerEtb;
  const usdt = etb / ECONOMY_RULES.etbPerUsdt;
  const eligible = etb >= ECONOMY_RULES.minEtb && etb <= ECONOMY_RULES.maxEtb;

  const liveMechanisms = [
    "Welcome credit (+50 XP once on account creation)",
    "Server-counted reading blocks (+50 XP per 30 min)",
    "First-pass chapter mock exams (55–75 XP, ≥60% & ≥60s)",
    "Referral rewards & milestone tiers (3, 5, 10 refs)",
    "Profile frames & 6 certificate templates",
  ];
  const plannedOrCapped = [
    "Automated bank / Telebirr payout API (currently manual)",
    "Season prize pools (UI displays examples until funded)",
    "Revenue model funding long-term cash rewards (unproven)",
    "Comprehension checks validating real reading attention",
  ];

  return (
    <SlideShell meta={meta} bgClassName="bg-[#FFFFFF] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="Rewards & Economy"
        title="Transparent Earning Rules & Live XP Calculator"
        subtitle="Uses exact default constants from business-rules.ts; clearly distinguishes live mechanics from future funding goals."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
        {/* Interactive XP -> ETB / USDT Calculator */}
        <div className="col-span-5 flex flex-col justify-between rounded-3xl bg-[#080D1D] p-6 text-white shadow-xl">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FF8A00]">
                <Coins className="size-4" /> Live Default Calculator
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-mono text-slate-300">
                10 XP = 1 ETB
              </span>
            </div>

            <div className="mt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#94A3B8]">Withdrawable Balance</span>
                <span className="text-3xl font-black text-white s2e-deck-tabular">
                  {xp.toLocaleString()} XP
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={10000}
                step={50}
                value={xp}
                onChange={(e) => setXp(Number(e.target.value))}
                aria-label="Simulated XP balance"
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#FF8A00]"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[500, 1000, 2500, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setXp(preset)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-[11px] font-bold transition s2e-deck-tabular",
                      xp === preset
                        ? "bg-[#FF8A00] text-[#080D1D]"
                        : "bg-white/10 text-slate-200 hover:bg-white/20",
                    )}
                  >
                    {preset.toLocaleString()} XP
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-[#111827] p-4">
                <div className="text-[11px] text-[#94A3B8]">ETB Equivalent</div>
                <div className="mt-1 text-2xl font-black text-[#FF8A00] s2e-deck-tabular">
                  {etb.toLocaleString()} ETB
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  Min {ECONOMY_RULES.minEtb} · Max {ECONOMY_RULES.maxEtb.toLocaleString()} ETB
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#111827] p-4">
                <div className="text-[11px] text-[#94A3B8]">USDT Reference</div>
                <div className="mt-1 text-2xl font-black text-[#4D8EFF] s2e-deck-tabular">
                  ${usdt.toFixed(2)}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  @{ECONOMY_RULES.etbPerUsdt} ETB · {ECONOMY_RULES.minUsdt}–{ECONOMY_RULES.maxUsdt}{" "}
                  USDT
                </div>
              </div>
            </div>
          </div>

          <div
            className={cn(
              "mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
              eligible
                ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                : "border-amber-400/35 bg-amber-500/15 text-amber-200",
            )}
          >
            {eligible
              ? `Eligible for withdrawal request (within ETB ${ECONOMY_RULES.minEtb}–${ECONOMY_RULES.maxEtb.toLocaleString()} & ETB ${ECONOMY_RULES.monthlyCapEtb.toLocaleString()}/mo default cap).`
              : `Below minimum ETB ${ECONOMY_RULES.minEtb} threshold (needs 500 XP).`}
          </div>
        </div>

        {/* Right Live vs Planned Split */}
        <div className="col-span-7 flex flex-col justify-between gap-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-emerald-900">
              <ShieldCheck className="size-5 text-emerald-600" />
              Implemented Earning Mechanisms (Live in Codebase)
            </div>
            <ul className="space-y-2">
              {liveMechanisms.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] text-emerald-950">
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-amber-900">
              <AlertTriangle className="size-5 text-[#FF8A00]" />
              Manual, Capped, or Planned (Not Yet Automated/Proven)
            </div>
            <ul className="space-y-2">
              {plannedOrCapped.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] text-amber-950">
                  <ArrowRight className="mt-0.5 size-4 shrink-0 text-[#FF8A00]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-[12px] text-slate-600">
            <span>Default monthly payout budget cap (admin-overridable):</span>
            <strong className="font-mono text-[#080D1D] s2e-deck-tabular">
              ETB {ECONOMY_RULES.monthlyCapEtb.toLocaleString()} / month
            </strong>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 13 — Withdrawals & Payment Ecosystem ───────────────────────────── */
export function PaymentsSlide({ meta }: { meta: SlideMeta }) {
  const workflow = [
    {
      title: "1. Pending",
      desc: "XP deducted atomically · idempotency key saved",
      color: "border-blue-400/40 bg-[#155EEF]/15 text-blue-200",
    },
    {
      title: "2. Approved",
      desc: "Staff verifies (never own request) & checks cap",
      color: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200",
    },
    {
      title: "3. Paid (Manual)",
      desc: "Staff sends cash externally & saves TX ref",
      color: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
    },
    {
      title: "Or Rejected",
      desc: "XP refunded exactly once + audit log entry",
      color: "border-rose-400/40 bg-rose-500/15 text-rose-200",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Withdrawals & Payments"
        title="15 Ethiopian Banks, Telebirr & USDT — Manual Payouts"
        subtitle="Supported disbursement channels from src/lib/ethiopian-banks.ts with an explicit human-reviewed settlement flow."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
        {/* Left Payout Simulator Screenshot */}
        <div className="col-span-5 flex min-h-0 flex-col gap-3">
          <BrowserFrame
            src="/presentation/screenshots/payout-simulator-dark.webp"
            alt="Study2Earn payout simulator screenshot"
            url="study2earn.vercel.app/#payouts"
            badge="Repo Screenshot"
            theme="dark"
            className="min-h-0 flex-1"
            imgClassName="object-contain bg-[#120d0e]"
          />
          <div className="rounded-xl border border-[#FF8A00]/40 bg-[#FF8A00]/12 px-3.5 py-2.5 text-[11.5px] leading-snug text-orange-100">
            <strong className="text-[#FF8A00]">Status Clarification:</strong> No automated bank or
            Telebirr API gateway is integrated yet. Transfers are executed manually by staff within{" "}
            <strong>{ECONOMY_RULES.payoutSla}</strong>.
          </div>
        </div>

        {/* Right Logo Grid + 4-stage workflow */}
        <div className="col-span-7 flex flex-col justify-between gap-4">
          <div className="rounded-2xl border border-white/10 bg-[#111827]/90 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                <Wallet className="size-4 text-[#FF8A00]" />
                16 Configured Channels (15 Banks + Telebirr) + Binance USDT
              </span>
              <span className="text-[10px] text-[#94A3B8]">Real logos from public/banks/</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {SUPPORTED_PAYOUT_CHANNELS.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center gap-2 rounded-lg border border-white/10 bg-white px-2.5 py-2 text-[#0F172A]"
                >
                  {b.logoUrl ? (
                    <img
                      src={b.logoUrl}
                      alt={b.short}
                      loading="lazy"
                      className="size-6 shrink-0 object-contain"
                    />
                  ) : (
                    <span className="size-6 rounded bg-slate-200" />
                  )}
                  <span className="truncate text-[11px] font-bold">{b.short}</span>
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#FF8A00]/30 bg-[#FF8A00]/10 px-3 py-1.5 text-[11px]">
              <span className="font-semibold text-orange-100">Plus: Binance USDT (UID Payout)</span>
              <span className="font-mono text-[#FF8A00]">
                Default: 1 USDT = {ECONOMY_RULES.etbPerUsdt} ETB (3–40 USDT)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {workflow.map((w) => (
              <div key={w.title} className={cn("rounded-xl border p-3.5", w.color)}>
                <div className="text-[13.5px] font-extrabold text-white">{w.title}</div>
                <div className="mt-1 text-[11.5px] leading-snug text-slate-200/90">{w.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 14 — Administration Dashboard (Interactive RBAC Explorer) ──────── */
export function AdminDashboardSlide({ meta }: { meta: SlideMeta }) {
  const [selectedRole, setSelectedRole] = useState<Role>("content_manager");

  const canOpen = (sectionId: string) => {
    if (selectedRole === "content_manager" && sectionId === "overview") return false;
    const req = SECTION_PERMISSIONS[sectionId as AdminSection];
    if (!req) return false;
    return req.some((perm) => roleCan(selectedRole, perm));
  };

  const allowedCount = ADMIN_SECTION_GROUPS.reduce(
    (sum, g) => sum + g.sections.filter((s) => canOpen(s.id)).length,
    0,
  );

  return (
    <SlideShell meta={meta} bgClassName="bg-[#FFFFFF] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="Administration Console · /admin"
        title="26 Permission-Controlled Sections Across 5 Groups"
        subtitle="Click any staff role below to inspect exact live section access from admin-access.ts."
      />

      {/* Interactive role selector */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-2.5">
        <div className="flex flex-wrap gap-1.5">
          {RBAC_ROLES_INFO.map((r) => (
            <button
              key={r.role}
              type="button"
              onClick={() => setSelectedRole(r.role)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-bold transition",
                selectedRole === r.role
                  ? "bg-[#155EEF] text-white shadow-sm"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-[#155EEF]/40",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="px-2 text-xs font-semibold text-slate-700 s2e-deck-tabular">
          Accesses <span className="font-black text-[#155EEF]">{allowedCount}</span> / 26 sections
        </div>
      </div>

      {/* 5 sidebar groups grid */}
      <div className="grid min-h-0 flex-1 grid-cols-5 gap-3">
        {ADMIN_SECTION_GROUPS.map((grp) => (
          <div
            key={grp.group}
            className="flex flex-col rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5"
          >
            <div className="mb-2.5 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#080D1D]">
              {grp.group}
            </div>
            <div className="flex flex-col gap-1.5">
              {grp.sections.map((s) => {
                const ok = canOpen(s.id);
                return (
                  <div
                    key={s.id}
                    className={cn(
                      "flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition",
                      ok
                        ? "border-[#155EEF]/35 bg-[#155EEF]/10 text-[#0F2A78]"
                        : "border-slate-200/70 bg-white/60 text-slate-400",
                    )}
                  >
                    <span className="truncate">{s.label}</span>
                    {ok ? (
                      <Check className="size-3.5 shrink-0 text-[#155EEF]" />
                    ) : (
                      <Lock className="size-3 shrink-0 text-slate-300" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          <strong>8 total roles:</strong> 6 open <code className="font-mono">/admin</code> above;{" "}
          <strong>Contributor</strong> and <strong>Student</strong> are blocked server-side. 21
          granular permissions enforced on every server call.
        </span>
        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-900">
          Auth-gated route — interactive blueprint shown (no live private screenshot captured)
        </span>
      </div>
    </SlideShell>
  );
}
