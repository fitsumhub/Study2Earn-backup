import {
  AlertTriangle,
  ArrowDownRight,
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
import { Bar, BarChart, CartesianGrid, LabelList, Tooltip, XAxis, YAxis } from "recharts";

import { AxisLabel, BarValue, DeckChart } from "@/components/presentation/DeckChart";
import { BrowserFrame, SlideHeader, SlideShell } from "@/components/presentation/SlidePrimitives";
import { CountText, revealProps, useDeckMotion } from "@/components/presentation/deck-motion";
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

/* ── Slide 16 — Gamification & XP System ──────────────────────────────────── */
export function GamificationSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  // The XP chart mounts at its reveal step, so the bars grow from zero then.
  const chartKey = !deck.animationsOn || deck.step >= 4 ? "shown" : "hidden";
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
        subtitle="Every XP rule below reflects the configured server-verified rule set."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        {/* Left Earning Sources + Connected Referral Track + Bottom Ledger */}
        <div className="col-span-6 flex flex-col justify-between gap-3">
          {/* 2x2 Architectural Hairline Earning Grid */}
          <div className="grid grid-cols-2 divide-x divide-y divide-[#FAF0EE]/10 overflow-hidden rounded-2xl border border-[#FAF0EE]/12 bg-[#201311]">
            {earningSources.map((s, idx) => (
              <div
                key={s.label}
                {...revealProps(deck, Math.floor(idx / 2) + 1)}
                className="flex flex-col justify-center p-4"
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#EEA599]">
                    {s.label}
                  </span>
                  <s.icon className="size-4 text-[#DBA01E]" />
                </div>
                <div className="font-serif text-[23px] font-bold leading-none text-[#FAF0EE] s2e-deck-tabular">
                  <CountText text={s.value} at={Math.floor(idx / 2) + 1} />
                </div>
                <div className="mt-1 text-[11px] text-[#A49896]">{s.note}</div>
              </div>
            ))}
          </div>

          {/* Connected 4-Node Referral Milestone Ladder */}
          <div
            {...revealProps(deck, 3)}
            className="rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#DE7A6A]">
                Referral Milestone Ladder
              </span>
              <span className="text-[11px] text-[#A49896]">Configured progressive bonuses</span>
            </div>
            <div className="relative px-4">
              <div
                className="s2e-phone-hidden absolute left-10 right-10 top-4 h-[2px] bg-gradient-to-r from-[#DE7A6A] to-[#DBA01E] opacity-60"
                aria-hidden="true"
              />
              <div className="s2e-timeline relative grid grid-cols-4 gap-2 text-center [--dot:32px]">
                {ECONOMY_RULES.referralTiers.map((t) => (
                  <div key={t.count} className="flex flex-col items-center">
                    <div className="flex size-8 items-center justify-center rounded-full border-2 border-[#201311] bg-[#873226] font-serif text-sm font-bold text-[#FAF0EE] s2e-deck-tabular">
                      {t.count}
                    </div>
                    <div className="mt-1 text-[10.5px] font-bold text-[#FAF0EE]">
                      {t.count === 1 ? "1 ref" : `${t.count} refs`}
                    </div>
                    <div className="text-[10px] font-semibold text-[#DBA01E]">
                      {t.xpBonus > 0 ? `+${t.xpBonus} XP` : "Badge"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Unified 3-column summary ribbon */}
          <div
            {...revealProps(deck, 3)}
            className="s2e-stats grid grid-cols-3 divide-x divide-[#FAF0EE]/10 rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] py-3 text-center"
          >
            <div className="px-2">
              <div className="font-serif text-2xl font-bold text-[#FAF0EE] s2e-deck-tabular">
                <CountText text={String(ECONOMY_RULES.certificateCount)} at={3} />
              </div>
              <div className="text-[11px] text-[#A49896]">Certificates</div>
            </div>
            <div className="px-2">
              <div className="font-serif text-2xl font-bold text-[#FAF0EE] s2e-deck-tabular">
                <CountText text={String(ECONOMY_RULES.frameCount)} at={3} />
              </div>
              <div className="text-[11px] text-[#A49896]">Profile Frames</div>
            </div>
            <div className="px-2">
              <div className="font-serif text-2xl font-bold text-[#DE7A6A] s2e-deck-tabular">
                <CountText text={String(ECONOMY_RULES.seededUniversities)} at={3} />
              </div>
              <div className="text-[11px] text-[#A49896]">Seeded Unis</div>
            </div>
          </div>
        </div>

        {/* Right XP Curve Chart + Leaderboard Banner */}
        <div className="col-span-6 flex min-h-0 flex-col justify-between gap-3">
          <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-5">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-serif text-[16px] font-bold text-[#FAF0EE]">
                First-Pass Exam XP Curve
              </span>
              <code className="rounded bg-[#FAF0EE]/10 px-2.5 py-0.5 font-mono text-[10.5px] text-[#DBA01E]">
                round(score/10) × 5 + 25
              </code>
            </div>
            <p className="mb-3 text-[11.5px] text-[#A49896]">
              Retakes, rushed submissions (&lt;60s), and scores below 60% award 0 XP.
            </p>
            <div {...revealProps(deck, 4)} className="min-h-0 flex-1">
              <DeckChart at={4} ms={900}>
                {(grows) => (
                  <BarChart
                    key={chartKey}
                    data={EXAM_XP_CURVE}
                    margin={{ top: 24, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(250,240,238,0.14)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="score"
                      interval={0}
                      tick={<AxisLabel fontSize={12} fill="#E4D9D7" fontWeight={600} />}
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      interval={0}
                      tick={<AxisLabel fontSize={11} fill="#A49896" />}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#201311",
                        border: "1px solid rgba(250,240,238,0.2)",
                        borderRadius: 10,
                        color: "#FAF0EE",
                        fontSize: 12,
                      }}
                      formatter={(v: number) => [
                        `${v} XP (${(v / 10).toFixed(1)} ETB eq.)`,
                        "First Pass",
                      ]}
                    />
                    <Bar
                      dataKey="xp"
                      fill="#DBA01E"
                      radius={[8, 8, 0, 0]}
                      isAnimationActive={grows}
                      animationDuration={900}
                    >
                      <LabelList
                        dataKey="xp"
                        content={<BarValue side="top" unit=" XP" />}
                        style={{ fontSize: 11, fontWeight: 700, fill: "#ECD96E" }}
                      />
                    </Bar>
                  </BarChart>
                )}
              </DeckChart>
            </div>
          </div>

          <div
            {...revealProps(deck, 4)}
            className="flex items-center gap-3.5 rounded-2xl border border-[#DE7A6A]/35 bg-[#873226]/18 p-4"
          >
            <Trophy className="size-8 shrink-0 text-[#DBA01E]" />
            <div>
              <div className="text-[13.5px] font-bold text-[#FAF0EE]">
                Weekly, Monthly, Yearly &amp; University Leaderboards
              </div>
              <p className="text-[11.5px] leading-snug text-[#E4D9D7]">
                Rankings count earned XP only — spending or withdrawing XP{" "}
                <strong>never lowers</strong> a student&apos;s rank. UI prizes are labeled examples.
              </p>
            </div>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Optional Standalone Reference: Rewards & Economy Calculator ──────────── */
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
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Rewards & Economy"
        title="Transparent Earning Rules & Live XP Calculator"
        subtitle="Default rule values as configured in the project; live mechanics separated from future funding goals."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
        <div className="col-span-5 flex flex-col justify-between rounded-3xl border border-[#DBA01E]/25 bg-[#201311] p-6 text-[#FAF0EE] shadow-xl">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#DBA01E]">
                <Coins className="size-4" /> Live Default Calculator
              </span>
              <span className="rounded-full border border-[#FAF0EE]/15 bg-[#FAF0EE]/5 px-2 py-0.5 font-mono text-[10px] text-[#E4D9D7]">
                10 XP = 1 ETB
              </span>
            </div>

            <div className="mt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#A49896]">Withdrawable Balance</span>
                <span className="font-serif text-3xl font-bold text-[#FAF0EE] s2e-deck-tabular">
                  <CountText text={`${xp.toLocaleString()} XP`} />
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
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#FAF0EE]/15 accent-[#DBA01E]"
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
                        ? "bg-[#DBA01E] text-[#130B0A]"
                        : "bg-[#FAF0EE]/10 text-[#E4D9D7] hover:bg-[#FAF0EE]/20",
                    )}
                  >
                    {preset.toLocaleString()} XP
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[#FAF0EE]/10 bg-[#271917] p-4">
                <div className="text-[11px] text-[#A49896]">ETB Equivalent</div>
                <div className="mt-1 font-serif text-2xl font-bold text-[#DBA01E] s2e-deck-tabular">
                  <CountText text={`${etb.toLocaleString()} ETB`} />
                </div>
                <div className="mt-0.5 text-[10px] text-[#A49896]">
                  Min {ECONOMY_RULES.minEtb} · Max {ECONOMY_RULES.maxEtb.toLocaleString()} ETB
                </div>
              </div>
              <div className="rounded-2xl border border-[#FAF0EE]/10 bg-[#271917] p-4">
                <div className="text-[11px] text-[#A49896]">USDT Reference</div>
                <div className="mt-1 font-serif text-2xl font-bold text-[#93C3CA] s2e-deck-tabular">
                  <CountText text={`$${usdt.toFixed(2)}`} />
                </div>
                <div className="mt-0.5 text-[10px] text-[#A49896]">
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
              <AlertTriangle className="size-5 text-[#D4961A]" />
              Manual, Capped, or Planned (Not Yet Automated/Proven)
            </div>
            <ul className="space-y-2">
              {plannedOrCapped.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] text-amber-950">
                  <ArrowRight className="mt-0.5 size-4 shrink-0 text-[#D4961A]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#ECDCD8] bg-[#F2E7E3] px-4 py-2.5 text-[12px] text-[#544542]">
            <span>Default monthly payout budget cap (admin-overridable):</span>
            <strong className="font-mono text-[#261715] s2e-deck-tabular">
              <CountText text={`ETB ${ECONOMY_RULES.monthlyCapEtb.toLocaleString()} / month`} />
            </strong>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 21 — Withdrawals & Payment Ecosystem ───────────────────────────── */
export function PaymentsSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Rewards & Manual Payouts · NBE FIS/01/2012 Aligned"
        title="Every Payout Is Reviewed and Disbursed by Staff"
        subtitle="10 XP = 1 ETB · ETB 50–5,000 per request · 3–40 USDT at 135 ETB · ETB 10,000 monthly cap (admin-adjustable)"
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        {/* Left Payout Simulator Screenshot */}
        <div className="col-span-6 flex min-h-0 flex-col justify-between gap-3">
          <BrowserFrame
            src="/presentation/screenshots/payout-simulator-dark.webp"
            width={1920}
            height={1230}
            alt="Study2Earn payout simulator screenshot"
            url="study2earn.vercel.app/#payouts"
            badge="Payout Simulator"
            theme="dark"
          />
          <div className="border-l-2 border-[#DBA01E] bg-[#DBA01E]/12 px-3.5 py-2.5 text-[11.5px] leading-snug text-[#FAF0EE]">
            <strong className="text-[#ECD96E]">Operational Notice (§1.5.4):</strong> No automated
            bank or Telebirr API gateway is active yet; staff execute transfers manually within{" "}
            <strong>{ECONOMY_RULES.payoutSla}</strong> and save TX references.
          </div>
        </div>

        {/* Right: Channel Matrix + Connected State-Machine Lifecycle */}
        <div className="col-span-6 flex min-h-0 flex-col justify-between gap-3.5">
          <div
            {...revealProps(deck, 1)}
            className="rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-4 shadow-2xs"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#FAF0EE]">
                <Wallet className="size-4 text-[#DBA01E]" />
                16 Configured Channels (15 Banks + Telebirr) + Binance USDT
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-full border border-[#93C3CA]/30 bg-[#0F6973]/30 px-2.5 py-0.5 text-[10px] font-semibold text-[#93C3CA]">
                ETB &amp; Crypto Rails
              </span>
            </div>
            <div className="s2e-phone-2 grid grid-cols-4 gap-2">
              {SUPPORTED_PAYOUT_CHANNELS.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center gap-2 rounded-lg border border-[#FAF0EE]/10 bg-[#FAF0EE]/[0.96] px-2.5 py-1.5 text-[#1C0F0C]"
                >
                  {b.logoUrl ? (
                    <img
                      src={b.logoUrl}
                      alt={b.short}
                      loading="lazy"
                      className="size-5 shrink-0 object-contain"
                    />
                  ) : (
                    <span className="size-5 rounded bg-[#F2E7E3]" />
                  )}
                  <span className="truncate text-[11px] font-bold">{b.short}</span>
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#DE7A6A]/30 bg-[#873226]/20 px-3 py-1.5 text-[11px]">
              <span className="font-bold text-[#FAF0EE]">Plus: Binance USDT (UID Payout)</span>
              <span className="font-mono font-bold text-[#ECD96E]">
                Default: 1 USDT = {ECONOMY_RULES.etbPerUsdt} ETB (3–40 USDT)
              </span>
            </div>
          </div>

          {/* Connected 4-State Lifecycle (Matches Figure 3.7 State Diagram) */}
          <div
            {...revealProps(deck, 2)}
            className="flex flex-col gap-2.5 rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-4 shadow-2xs"
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#CABEBC]">
              <span>Withdrawal State Machine · Figure 3.7</span>
              <span className="font-mono text-[#DBA01E]">Staff-verified</span>
            </div>

            {/* Linear happy path */}
            <div className="s2e-flow-steps flex items-center gap-2">
              <div className="flex-1 rounded-xl border border-[#93C3CA]/35 bg-[#0F6973]/25 p-2.5">
                <div className="text-[12.5px] font-extrabold text-[#93C3CA]">1. Pending</div>
                <div className="text-[11px] leading-snug text-[#E4D9D7]">
                  XP locked atomically · idempotency key saved
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-[#A49896]" />
              <div className="flex-1 rounded-xl border border-[#DBA01E]/35 bg-[#DBA01E]/15 p-2.5">
                <div className="text-[12.5px] font-extrabold text-[#ECD96E]">2. Approved</div>
                <div className="text-[11px] leading-snug text-[#E4D9D7]">
                  No self-approval · monthly cap verified
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-[#A49896]" />
              <div className="flex-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-2.5">
                <div className="text-[12.5px] font-extrabold text-emerald-300">
                  3. Paid (Manual)
                </div>
                <div className="text-[11px] leading-snug text-[#E4D9D7]">
                  External bank / Telebirr transfer + TX ID logged
                </div>
              </div>
            </div>

            {/* Rejection branch */}
            <div className="flex items-center gap-2.5 rounded-xl border border-[#DE7A6A]/35 bg-[#873226]/20 px-3 py-2">
              <ArrowDownRight className="size-4 shrink-0 text-[#EEA599]" />
              <span className="text-[11.5px] font-medium text-[#FAF0EE]">
                <strong className="mr-1.5 font-extrabold text-[#EEA599]">
                  Or Rejected (from Pending / Approved):
                </strong>
                XP refunded exactly once + immutable audit log entry recorded.
              </span>
            </div>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 18 — Administration Dashboard (Interactive Console Explorer) ─────── */
export function AdminDashboardSlide({ meta }: { meta: SlideMeta }) {
  const [selectedRole, setSelectedRole] = useState<Role>("content_manager");
  const deck = useDeckMotion();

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
  const roleMeta = RBAC_ROLES_INFO.find((r) => r.role === selectedRole);

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Administration Console · /admin"
        title="26 Permission-Controlled Sections Across 5 Groups"
        subtitle="Select a staff role inside the console bar to inspect live section access enforced server-side."
      />

      {/* Interactive Admin Console Frame */}
      <div
        {...revealProps(deck, 1)}
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#ECDCD8] bg-white shadow-lg"
      >
        {/* Console Dark Header Bar + Role Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FAF0EE]/10 bg-[#201311] px-4 py-2.5 text-[#FAF0EE]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#DBA01E]">
              Role:
            </span>
            {RBAC_ROLES_INFO.map((r) => (
              <button
                key={r.role}
                type="button"
                onClick={() => setSelectedRole(r.role)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition",
                  selectedRole === r.role
                    ? "bg-[#873226] text-white shadow-xs"
                    : "border border-[#FAF0EE]/12 bg-[#FAF0EE]/[0.05] text-[#CABEBC] hover:text-white",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 text-xs s2e-deck-tabular">
            <span className="text-[#A49896]">
              <strong className="text-[#DBA01E]">
                <CountText text={String(roleMeta?.permCount ?? 0)} at={1} />
              </strong>{" "}
              {roleMeta?.permCount === 1 ? "permission" : "permissions"}
            </span>
            <span className="rounded-md border border-[#DBA01E]/35 bg-[#DBA01E]/12 px-2.5 py-0.5 font-bold text-[#ECD96E]">
              <CountText text={`${allowedCount} / 26 sections`} at={1} />
            </span>
          </div>
        </div>

        {/* 5 Sidebar Groups Canvas */}
        <div className="s2e-tablet-3 grid min-h-0 flex-1 grid-cols-5 divide-x divide-[#F2E7E3] bg-[#FCF7F5]">
          {ADMIN_SECTION_GROUPS.map((grp) => {
            const openInGroup = grp.sections.filter((s) => canOpen(s.id)).length;
            return (
              <div key={grp.group} className="flex min-h-0 flex-col p-3.5">
                <div className="mb-2.5 flex items-center justify-between gap-1 border-b border-[#F2E7E3] pb-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#261715]">
                    {grp.group}
                  </span>
                  <span className="rounded bg-[#F2E7E3] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#544542] s2e-deck-tabular">
                    <CountText text={`${openInGroup}/${grp.sections.length}`} at={1} />
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {grp.sections.map((s) => {
                    const ok = canOpen(s.id);
                    return (
                      <div
                        key={s.id}
                        className={cn(
                          "flex flex-nowrap items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
                          ok
                            ? "border-[#F7CDC5] bg-[#FEF5F3] text-[#873226] shadow-2xs"
                            : "border-transparent bg-[#F2E7E3]/75 text-[#695B58]",
                        )}
                      >
                        <span className="truncate">{s.label}</span>
                        {ok ? (
                          <Check className="size-3.5 shrink-0 text-[#9E3B2E]" />
                        ) : (
                          <Lock className="size-3 shrink-0 text-[#A59E9B]" />
                        )}
                      </div>
                    );
                  })}
                </div>
                {grp.group === "Appearance" && (
                  <div className="mt-3 rounded-lg border border-[#ECDCD8] bg-white p-2.5 text-[10.5px] leading-snug text-[#544542]">
                    Controls <strong>34 light &amp; dark themes</strong>, seasonal schedules &amp;
                    token palettes (§5.3.7).
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#544542]">
        <span>
          <strong>8 total roles:</strong> 6 open <code className="font-mono">/admin</code> above;{" "}
          <strong>Contributor</strong> and <strong>Student</strong> are blocked server-side. 21
          permissions checked on every mutation.
        </span>
        <span className="rounded-md border border-[#F7CDC5] bg-[#FEF5F3] px-2.5 py-0.5 font-medium text-[#9E3B2E]">
          Interactive RBAC explorer · Zero client-only gating
        </span>
      </div>
    </SlideShell>
  );
}
