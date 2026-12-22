import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronRight, Clock, Coins } from "lucide-react";
import { useState, type CSSProperties } from "react";

import { UsdtLogo } from "@/components/usdt-logo";
import { landingContent } from "@/content/landingContent";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { cn } from "@/lib/utils";

import { fillText, useLandingText, useTilt } from "./landing-hooks";
import { landingIcon } from "./landing-icons";
import { LandingSection, Reveal, SectionHeader } from "./landing-primitives";

const { howItWorks } = landingContent;

/** 3D miniature fanned MoE hardcover textbooks floating above a soft contact shadow. */
function ReadStage3D({ active }: { active: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-linear-to-br from-sky-500/8 via-background to-primary/8 dark:from-sky-500/12 dark:via-slate-900/60 dark:to-primary/10"
      style={{ perspective: "900px" }}
    >
      {/* Subtle floor grid + contact shadow */}
      <span className="pointer-events-none absolute inset-x-10 bottom-3 h-4 rounded-full bg-slate-900/18 blur-md dark:bg-black/55" />

      {/* Back tilted Chemistry volume */}
      <div
        className={cn(
          "absolute left-1/2 h-20 w-14 rounded-r-md rounded-l-[3px] border border-emerald-300/40 bg-linear-to-br from-emerald-700 via-emerald-800 to-teal-950 shadow-xl transition-transform duration-500 ease-out",
          active ? "scale-105" : "scale-100",
        )}
        style={{
          transform: active
            ? "translateX(-115%) translateY(-4px) rotateY(-24deg) rotateZ(-10deg)"
            : "translateX(-105%) translateY(2px) rotateY(-22deg) rotateZ(-8deg)",
          boxShadow:
            "-3px 0 0 0 rgba(0,0,0,0.28), 3px 0 0 0 #ede5cc, 6px 14px 20px -8px rgba(0,0,0,0.45)",
        }}
      >
        <span className="absolute inset-y-0 left-0 w-2 bg-black/25" />
        <span className="absolute inset-x-2.5 top-2.5 h-1 rounded-full bg-amber-300/80" />
        <span className="absolute inset-x-2.5 top-5 h-0.5 rounded-full bg-white/40" />
        <span className="absolute inset-x-2.5 bottom-3 font-mono text-[7px] font-bold tracking-wider text-emerald-100/90">
          CHEM
        </span>
      </div>

      {/* Center hero Physics volume */}
      <div
        className={cn(
          "relative z-10 h-22 w-16 rounded-r-md rounded-l-[3px] border border-sky-200/40 bg-linear-to-br from-sky-600 via-blue-700 to-slate-900 shadow-2xl transition-transform duration-500 ease-out",
          active ? "-translate-y-2 scale-105" : "-translate-y-0.5",
        )}
        style={{
          transform: active
            ? "translateY(-8px) rotateY(-14deg) rotateX(6deg)"
            : "translateY(-2px) rotateY(-10deg) rotateX(5deg)",
          boxShadow:
            "-4px 0 0 0 rgba(15,23,42,0.45), 4px 0 0 0 #f4ebd0, 5px 0 0 0 #d8ceb0, 10px 18px 24px -8px rgba(15,23,42,0.5)",
        }}
      >
        <span className="absolute inset-y-0 left-0 w-2.5 bg-linear-to-r from-black/45 to-transparent" />
        {/* Satin ribbon bookmark */}
        <span className="absolute -top-0.5 right-2.5 h-6 w-2 bg-linear-to-b from-amber-300 to-amber-500 shadow-sm [clip-path:polygon(0_0,100%_0,100%_100%,50%_75%,0_100%)]" />
        {/* Ethiopian tricolor headband */}
        <span className="absolute top-0 left-0 h-[2.5px] w-2.5 bg-linear-to-r from-emerald-500 via-amber-400 to-rose-500" />
        <div className="absolute inset-x-2.5 bottom-3 space-y-1">
          <span className="block h-0.5 w-8 rounded-full bg-white/45" />
          <span className="block font-mono text-[8px] font-extrabold tracking-wide text-white">
            PHYS
          </span>
          <span className="block font-mono text-[6.5px] font-semibold text-sky-200/90">1011</span>
        </div>
      </div>

      {/* Right tilted Math volume */}
      <div
        className={cn(
          "absolute left-1/2 h-20 w-14 rounded-r-md rounded-l-[3px] border border-violet-300/35 bg-linear-to-br from-violet-600 via-indigo-800 to-slate-950 shadow-xl transition-transform duration-500 ease-out",
          active ? "scale-105" : "scale-100",
        )}
        style={{
          transform: active
            ? "translateX(15%) translateY(-3px) rotateY(22deg) rotateZ(10deg)"
            : "translateX(5%) translateY(3px) rotateY(20deg) rotateZ(8deg)",
          boxShadow:
            "-3px 0 0 0 rgba(0,0,0,0.3), 3px 0 0 0 #ede5cc, 6px 14px 20px -8px rgba(0,0,0,0.45)",
        }}
      >
        <span className="absolute inset-y-0 left-0 w-2 bg-black/25" />
        <span className="absolute inset-x-2.5 top-2.5 h-1 rounded-full bg-sky-300/80" />
        <span className="absolute inset-x-2.5 bottom-3 font-mono text-[7px] font-bold tracking-wider text-violet-100/90">
          MATH
        </span>
      </div>

      {/* Floating XP pill */}
      <span
        className={cn(
          "absolute top-2.5 right-3 z-20 inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-card/95 px-2 py-0.5 font-mono text-[9.5px] font-bold text-amber-700 shadow-md transition-transform duration-500 dark:text-amber-300",
          active && "-translate-y-1 scale-105",
        )}
      >
        <Coins className="size-2.5 text-amber-500" />
        +50 XP
      </span>
    </div>
  );
}

/** 3D layered mock exam sheets with floating timer and 50 Qs badge. */
function ExamStage3D({ active }: { active: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-linear-to-br from-amber-500/8 via-background to-primary/8 dark:from-amber-500/10 dark:via-slate-900/60 dark:to-primary/10"
      style={{ perspective: "900px" }}
    >
      <span className="pointer-events-none absolute inset-x-12 bottom-2.5 h-4 rounded-full bg-slate-900/15 blur-md dark:bg-black/55" />

      {/* Back stacked exam sheet */}
      <div
        className="absolute h-20 w-36 rounded-xl border border-border/80 bg-muted/90 shadow-md transition-transform duration-500 ease-out"
        style={{
          transform: active
            ? "translateX(-12px) translateY(3px) rotateY(-12deg) rotateX(14deg) rotateZ(-6deg)"
            : "translateX(-8px) translateY(5px) rotateY(-10deg) rotateX(12deg) rotateZ(-4deg)",
        }}
      />

      {/* Front interactive-looking CBT exam card */}
      <div
        className={cn(
          "relative z-10 w-40 rounded-xl border border-border/90 bg-card p-2.5 shadow-2xl transition-transform duration-500 ease-out",
          active ? "-translate-y-1.5" : "translate-y-0",
        )}
        style={{
          transform: active
            ? "translateY(-5px) rotateY(-10deg) rotateX(10deg) rotateZ(-1deg)"
            : "rotateY(-8deg) rotateX(10deg) rotateZ(0deg)",
          boxShadow: "0 4px 0 0 rgba(15,23,42,0.08), 0 18px 28px -12px rgba(15,23,42,0.35)",
        }}
      >
        <div className="mb-1.5 flex items-center justify-between gap-1">
          <span className="font-mono text-[7.5px] font-bold tracking-wider text-primary uppercase">
            Q1 / 50
          </span>
          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[7.5px] font-bold text-amber-800 dark:text-amber-300">
            <Clock className="size-2" />
            49:59
          </span>
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background/70 px-1.5 py-1">
            <span className="size-2 rounded-full border border-muted-foreground/50" />
            <span className="h-1 flex-1 rounded-full bg-muted-foreground/25" />
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/50 bg-emerald-500/12 px-1.5 py-1">
            <span className="grid size-2.5 place-items-center rounded-full bg-emerald-600 text-white">
              <Check className="size-1.5 stroke-[3]" />
            </span>
            <span className="h-1 w-3/4 rounded-full bg-emerald-700/60 dark:bg-emerald-400/70" />
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background/70 px-1.5 py-1">
            <span className="size-2 rounded-full border border-muted-foreground/50" />
            <span className="h-1 w-2/3 rounded-full bg-muted-foreground/25" />
          </div>
        </div>
      </div>

      {/* Floating score/XP badge */}
      <span
        className={cn(
          "absolute top-2.5 right-3 z-20 rounded-full border border-emerald-500/40 bg-card/95 px-2 py-0.5 font-mono text-[9.5px] font-bold text-emerald-700 shadow-md transition-transform duration-500 dark:text-emerald-300",
          active && "-translate-y-1 scale-105",
        )}
      >
        +200 XP
      </span>
    </div>
  );
}

/** 3D Birr/XP payout card + stacked metallic coins + real bank & USDT medallions. */
function PayoutStage3D({ active, xpPerEtb }: { active: boolean; xpPerEtb: number }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-linear-to-br from-emerald-500/8 via-background to-amber-500/10 dark:from-emerald-500/12 dark:via-slate-900/60 dark:to-amber-500/10"
      style={{ perspective: "900px" }}
    >
      <span className="pointer-events-none absolute inset-x-10 bottom-2.5 h-4 rounded-full bg-slate-900/18 blur-md dark:bg-black/55" />

      {/* Sculpted 3D Study2Earn payout card */}
      <div
        className="relative z-10 w-38 rounded-xl border border-white/25 bg-linear-to-br from-primary via-primary to-slate-900 p-2.5 text-primary-foreground shadow-2xl transition-transform duration-500 ease-out"
        style={{
          transform: active
            ? "translateX(-10px) translateY(-6px) rotateY(14deg) rotateX(10deg) rotateZ(-2deg)"
            : "translateX(-8px) translateY(-1px) rotateY(12deg) rotateX(8deg) rotateZ(-1deg)",
          boxShadow: "0 4px 0 0 rgba(0,0,0,0.25), 10px 18px 26px -10px rgba(15,23,42,0.5)",
        }}
      >
        <div className="flex items-center justify-between">
          <span className="font-mono text-[7px] font-bold tracking-[0.14em] uppercase opacity-80">
            ETB WALLET
          </span>
          <span className="size-3.5 rounded-sm bg-linear-to-br from-amber-200 to-amber-500 shadow-inner" />
        </div>
        <p className="mt-2 font-serif text-[13.5px] leading-none font-bold whitespace-nowrap tabular-nums">
          {xpPerEtb} XP = 1 ETB
        </p>
        <div className="mt-2.5 flex items-center gap-1">
          <span
            className="grid h-4 w-5 place-items-center overflow-hidden rounded p-0.5 shadow-xs"
            style={{ backgroundColor: "#FFFFFF" }}
          >
            <img src="/banks/cbe.svg" alt="" className="size-full object-contain" loading="lazy" />
          </span>
          <span
            className="grid h-4 w-5 place-items-center overflow-hidden rounded p-0.5 shadow-xs"
            style={{ backgroundColor: "#FFFFFF" }}
          >
            <img
              src="/banks/telebirr.svg"
              alt=""
              className="size-full object-contain"
              loading="lazy"
            />
          </span>
          <UsdtLogo size="xs" className="size-4 rounded" />
        </div>
      </div>

      {/* Stacked 3D metallic Birr coin tower */}
      <div
        className={cn(
          "relative z-20 -ml-2 mt-4 flex flex-col items-center transition-transform duration-500 ease-out",
          active && "-translate-y-1.5 scale-105",
        )}
      >
        {[0, 1, 2].map((layer) => (
          <span
            key={layer}
            className={cn(
              "grid h-4 w-10 place-items-center rounded-full border border-amber-200/80 bg-linear-to-r from-amber-400 via-yellow-200 to-amber-500 font-mono text-[6.5px] font-extrabold text-amber-950 shadow-md",
              layer > 0 && "-mt-2",
            )}
            style={{
              zIndex: 3 - layer,
              boxShadow: "0 2.5px 0 0 #b45309, 0 5px 8px -3px rgba(0,0,0,0.35)",
            }}
          >
            {layer === 0 ? "ETB" : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Individual 3D extruded step card with pointer-tracking tilt & glossy sheen. */
function StepCard3D({
  step,
  index,
  isCurrent,
  isReached,
  xpPerEtb,
  onActivate,
}: {
  step: (typeof howItWorks.steps)[number];
  index: number;
  isCurrent: boolean;
  isReached: boolean;
  xpPerEtb: number;
  onActivate: () => void;
}) {
  const t = useLandingText();
  const cardRef = useTilt<HTMLDivElement>(5);
  const Icon = landingIcon(step.icon);
  const values = { xp: xpPerEtb };

  const cardStyle = {
    boxShadow: isCurrent
      ? "0 6px 0 0 color-mix(in oklab, var(--primary) 28%, transparent), 0 24px 44px -18px rgba(15,23,42,0.28)"
      : "0 4px 0 0 color-mix(in oklab, var(--border) 85%, transparent), 0 16px 32px -18px rgba(15,23,42,0.22)",
  } as CSSProperties;

  return (
    <li
      onMouseEnter={onActivate}
      onFocus={onActivate}
      onClick={onActivate}
      className="relative min-w-0"
    >
      <Reveal className="h-full">
        <div
          ref={cardRef}
          style={cardStyle}
          className={cn(
            "s2e-tilt s2e-glare relative flex h-full flex-col overflow-hidden rounded-3xl border bg-card p-4 transition-all duration-300 sm:p-5",
            isCurrent
              ? "-translate-y-1 border-primary/50 ring-1 ring-primary/15"
              : "border-border/80 hover:border-primary/35",
          )}
        >
          {/* Sculpted 3D visual preview stage */}
          {step.id === "read" ? (
            <ReadStage3D active={isCurrent} />
          ) : step.id === "exams" ? (
            <ExamStage3D active={isCurrent} />
          ) : (
            <PayoutStage3D active={isCurrent} xpPerEtb={xpPerEtb} />
          )}

          {/* Crisp grounded numeral + heading (kept outside translateZ so text stays razor-sharp) */}
          <div className="mt-4 flex items-center gap-3">
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-xl font-serif text-base font-bold transition-all duration-300",
                isReached
                  ? "bg-primary text-primary-foreground shadow-[0_3px_0_0_rgba(0,0,0,0.22),0_10px_18px_-6px_var(--primary)]"
                  : "bg-primary/12 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]",
                isCurrent && "scale-105",
              )}
            >
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="font-serif text-lg leading-snug font-semibold text-foreground">
              {t(step.title)}
            </h3>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t(step.body)}</p>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border/55 pt-3.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary tabular-nums">
              <Icon aria-hidden="true" className="size-3.5" />
              {fillText(t(step.reward), values)}
            </span>
            <Link
              to={step.link.href}
              className="inline-flex items-center gap-1 rounded-md text-sm font-semibold text-primary transition hover:translate-x-0.5 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {t(step.link.label)}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
      </Reveal>
    </li>
  );
}

/** Three extruded 3D steps with sculptural mini-stages, glowing progress rail, and arrow bridges. */
export function LandingHowItWorks() {
  const t = useLandingText();
  const { config } = useRewardsControl();
  const [activeStep, setActiveStep] = useState(0);
  const titleId = `${howItWorks.id}-title`;
  const railWidth = activeStep === 0 ? "0%" : activeStep === 1 ? "50%" : "100%";

  return (
    <LandingSection id={howItWorks.id} labelledBy={titleId}>
      <SectionHeader
        id={titleId}
        eyebrow={t(howItWorks.eyebrow)}
        title={t(howItWorks.title)}
        subtitle={t(howItWorks.subtitle)}
      />

      {/* Interactive 3D step stepper rail (cleanly above cards, zero clipping behind corners) */}
      <div
        aria-hidden="true"
        className="mx-auto mt-5 hidden max-w-2xl items-center justify-between px-6 md:flex"
      >
        <div className="relative flex w-full items-center justify-between">
          <span className="absolute inset-x-4 h-1 rounded-full bg-border/80 shadow-inner" />
          <span
            className="absolute left-4 h-1 rounded-full bg-primary shadow-[0_0_10px_var(--primary)] transition-[width] duration-500 ease-out"
            style={{
              width: `calc(${railWidth} - ${activeStep === 0 ? "0px" : activeStep === 1 ? "1rem" : "2rem"})`,
            }}
          />
          {howItWorks.steps.map((step, i) => {
            const reached = i <= activeStep;
            const current = i === activeStep;
            return (
              <span
                key={step.id}
                className={cn(
                  "relative z-10 grid size-7 place-items-center rounded-full border-2 font-mono text-[10.5px] font-bold transition-all duration-300",
                  reached
                    ? "border-primary bg-primary text-primary-foreground shadow-md"
                    : "border-border bg-card text-muted-foreground",
                  current && "scale-115 ring-4 ring-primary/18",
                )}
              >
                {i + 1}
              </span>
            );
          })}
        </div>
      </div>

      <ol className="relative mt-4 grid gap-4 md:grid-cols-3 md:gap-5">
        {howItWorks.steps.map((step, index) => (
          <StepCard3D
            key={step.id}
            step={step}
            index={index}
            isCurrent={index === activeStep}
            isReached={index <= activeStep}
            xpPerEtb={config.xpPerEtb}
            onActivate={() => setActiveStep(index)}
          />
        ))}

        {/* Floating directional 3D bridges between the cards on md+ */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[4.8rem] left-[calc(33.333%-0.75rem)] z-20 hidden size-7 place-items-center rounded-full border border-border/80 bg-card text-primary shadow-md md:grid"
        >
          <ChevronRight className="size-4" />
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[4.8rem] left-[calc(66.666%-0.75rem)] z-20 hidden size-7 place-items-center rounded-full border border-border/80 bg-card text-primary shadow-md md:grid"
        >
          <ChevronRight className="size-4" />
        </span>
      </ol>
    </LandingSection>
  );
}
