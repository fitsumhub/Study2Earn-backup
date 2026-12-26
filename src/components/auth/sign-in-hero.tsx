import { BadgeCheck, BookOpen, HelpCircle, Landmark, Sparkles, Timer } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";

import { formatLoginText, getLoginCopy } from "@/content/loginI18n";
import { useLang } from "@/hooks/use-lang";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { useSiteContent } from "@/hooks/use-site-content";
import { getEthiopianYear } from "@/lib/ethiopian-calendar";
import { cn } from "@/lib/utils";

/** Position in the fade-up stagger (see .s2e-hero-rise in styles.css). */
const rise = (index: number) => ({ "--rise-i": index }) as CSSProperties;

const pillClass =
  "s2e-hero-pill-3d inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 font-semibold hover:border-slate-300 dark:border-white/15 dark:bg-slate-900/90 dark:hover:border-white/25";

/**
 * Editorial frosted-glass hero for `/login` and `/register`.
 * Sits over the campus backdrop in AuthShell: headline, Amharic line, core message (desktop/tablet),
 * and three steps from studying to Birr (horizontal scroll row under 768px).
 */
export function SignInHero({ onOpenPayouts }: { onOpenPayouts?: () => void }) {
  const { content } = useSiteContent();
  const { hero } = content;
  const { config } = useRewardsControl();
  const { lang } = useLang();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeLang = mounted ? lang : "en";
  const c = getLoginCopy(activeLang);
  const ecYear = getEthiopianYear();

  const steps = [
    {
      num: "01",
      title: c.step1Title,
      detail: c.step1Detail,
      icon: BookOpen,
      badgeClass:
        "bg-sky-500/15 text-sky-700 ring-1 ring-sky-500/25 dark:bg-sky-400/20 dark:text-sky-200 dark:ring-sky-400/30",
      cardAccent: "hover:border-sky-300/90 dark:hover:border-sky-400/35",
      numClass: "text-sky-700 bg-sky-500/10 dark:text-sky-300 dark:bg-sky-400/15",
    },
    {
      num: "02",
      title: c.step2Title,
      detail: c.step2Detail,
      icon: Timer,
      badgeClass:
        "bg-amber-500/18 text-amber-800 ring-1 ring-amber-500/25 dark:bg-amber-400/20 dark:text-amber-200 dark:ring-amber-400/30",
      cardAccent: "hover:border-amber-300/90 dark:hover:border-amber-400/35",
      numClass: "text-amber-800 bg-amber-500/12 dark:text-amber-200 dark:bg-amber-400/15",
    },
    {
      num: "03",
      title: c.step3Title,
      detail: formatLoginText(c.step3Detail, { rate: config.xpPerEtb }),
      icon: Landmark,
      badgeClass:
        "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:bg-emerald-400/20 dark:text-emerald-200 dark:ring-emerald-400/30",
      cardAccent: "hover:border-emerald-300/90 dark:hover:border-emerald-400/35",
      numClass: "text-emerald-800 bg-emerald-500/12 dark:text-emerald-200 dark:bg-emerald-400/15",
      hasPayoutsLink: true,
    },
  ];

  return (
    <section
      data-hero="root"
      aria-labelledby="sign-in-hero-title"
      className="s2e-hero relative overflow-hidden rounded-[28px] border border-white/95 bg-white/92 p-5 text-slate-900 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/6 backdrop-blur-2xl sm:p-7 lg:p-8 dark:border-white/15 dark:bg-[#0b141d]/92 dark:text-white dark:ring-white/10 dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.75)]"
    >
      {/* Signature Ethiopian Tricolor Top Accent */}
      <div
        aria-hidden="true"
        className="s2e-water-bar pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-50 dark:opacity-25"
        style={{ backgroundImage: "var(--s2e-pattern)" }}
      />
      <div
        aria-hidden="true"
        className="s2e-hero-float pointer-events-none absolute -top-24 -right-24 size-[320px] rounded-full bg-gradient-to-br from-sky-300/25 via-blue-400/15 to-amber-300/20 blur-3xl dark:from-sky-500/15 dark:to-amber-500/12"
      />
      <div
        aria-hidden="true"
        className="s2e-hero-float pointer-events-none absolute -bottom-24 -left-20 size-[260px] rounded-full bg-gradient-to-tr from-emerald-300/20 via-sky-300/10 to-transparent blur-3xl dark:from-emerald-500/12"
      />

      <div className="relative space-y-4 md:space-y-5">
        {/* Eyebrow Pill: dynamic Ethiopian Calendar year (hidden below md to keep mobile hero compact) */}
        <div
          data-hero="eyebrow"
          data-hero-anim
          style={rise(0)}
          className="s2e-hero-rise hidden max-w-full flex-wrap items-center gap-2 rounded-full border border-sky-200/90 bg-white/95 p-1 pr-4 shadow-xs md:inline-flex dark:border-sky-500/35 dark:bg-slate-900/90"
        >
          <span className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-600 to-blue-700 px-3 py-1 text-[11px] font-bold tracking-wider text-white uppercase shadow-xs">
            <span className="relative flex size-2 items-center justify-center" aria-hidden="true">
              <span className="s2e-live-beacon absolute inline-flex size-full rounded-full bg-emerald-300/75" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-300" />
            </span>
            {formatLoginText(c.ecBadge, { year: ecYear })}
          </span>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <BookOpen aria-hidden="true" className="size-3.5 text-sky-700 dark:text-sky-300" />
            {c.curriculumBasis}
          </span>
        </div>

        {/* Display Headline */}
        <div className="space-y-2.5 md:space-y-3">
          <h2
            id="sign-in-hero-title"
            data-hero="headline"
            data-hero-anim
            style={rise(1)}
            className="s2e-hero-rise s2e-hero-title font-serif text-3xl leading-[1.08] font-black tracking-tight text-slate-900 sm:text-[42px] xl:text-[50px] dark:text-white"
          >
            {c.heroHeadline}{" "}
            <span
              data-hero="headline-accent"
              className="mt-1 block bg-gradient-to-r from-sky-700 via-blue-700 to-cyan-600 bg-clip-text text-transparent italic sm:mt-1.5 dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200"
            >
              {c.heroAccent}
            </span>
          </h2>

          <div
            data-hero="amharic-row"
            data-hero-anim
            style={rise(2)}
            className="s2e-hero-rise hidden flex-wrap items-center gap-2.5 md:flex"
          >
            <span
              lang="am"
              data-hero="amharic"
              className="s2e-hero-am inline-flex items-center gap-1.5 rounded-lg border border-amber-600/30 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-950 shadow-2xs dark:border-amber-400/30 dark:bg-amber-500/20 dark:text-amber-100"
            >
              <span
                aria-hidden="true"
                className="rounded-sm bg-emerald-800 px-1 text-[9px] leading-4 font-extrabold text-white"
              >
                ET
              </span>
              <span>{hero.amharic}</span>
            </span>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {c.heroAudience}
            </span>
          </div>
        </div>

        {/* Lead Paragraph: desktop & tablet only (hidden below 768px per mobile-first layout) */}
        <p
          data-hero="paragraph"
          data-hero-anim
          style={rise(3)}
          className="s2e-hero-rise hidden max-w-xl text-base leading-relaxed text-slate-800 md:block dark:text-slate-100"
        >
          {c.heroParagraph}
        </p>

        {/* 3-Step Progression: 3D tactile cards with animated flow connector */}
        <div className="space-y-2.5">
          <div className="s2e-hero-stage relative">
            <div
              aria-hidden="true"
              className="s2e-hero-flow-line pointer-events-none absolute top-7 right-12 left-12 hidden h-0.5 rounded-full bg-gradient-to-r from-sky-400/60 via-amber-400/70 via-emerald-400/70 to-sky-400/60 md:block dark:from-sky-400/35 dark:via-amber-400/40 dark:to-emerald-400/40"
            />
            <ol
              data-hero="steps"
              data-hero-anim
              style={rise(4)}
              className="s2e-hero-rise relative -mx-1 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-3 md:overflow-visible md:px-0 md:pb-1"
            >
              {steps.map((step) => (
                <li
                  key={step.num}
                  className={cn(
                    "s2e-hero-step-3d group flex min-w-[200px] shrink-0 snap-start flex-col justify-between gap-2.5 rounded-2xl border border-slate-200/90 bg-white/98 p-3.5 md:min-w-0 dark:border-white/15 dark:bg-slate-900/95",
                    step.cardAccent,
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-xl shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3",
                        step.badgeClass,
                      )}
                    >
                      <step.icon aria-hidden="true" className="size-4" />
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider",
                        step.numClass,
                      )}
                    >
                      {step.num}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] leading-snug font-bold text-slate-900 dark:text-white">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-snug font-semibold text-slate-600 dark:text-slate-300">
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {onOpenPayouts ? (
            <div className="flex items-center justify-start md:justify-end">
              <button
                type="button"
                onClick={onOpenPayouts}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-sky-200/80 bg-sky-50/90 px-3 py-1 text-xs font-bold text-sky-800 shadow-2xs transition hover:border-sky-300 hover:bg-sky-100/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-sky-400/25 dark:bg-sky-500/12 dark:text-sky-200 dark:hover:bg-sky-500/20"
              >
                <HelpCircle aria-hidden="true" className="size-3.5 shrink-0" />
                <span>
                  {config.xpPerEtb} XP = 1 ETB · {c.howPayoutsWork}
                </span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Trust Pills: desktop & tablet only (hidden below 768px per mobile-first layout) */}
        <ul
          data-hero="trust"
          data-hero-anim
          style={rise(5)}
          className="s2e-hero-rise hidden flex-wrap items-center gap-2 text-xs text-slate-800 md:flex md:gap-2.5 dark:text-slate-100"
        >
          <li className={pillClass}>
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300">
              <BadgeCheck aria-hidden="true" className="size-3.5" />
            </span>
            <span>
              <strong className="font-bold text-slate-900 dark:text-white">
                {c.trustFreeStrong}
              </strong>{" "}
              {c.trustFreeRest}
            </span>
          </li>
          <li className={pillClass}>
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300">
              <Sparkles aria-hidden="true" className="size-3.5" />
            </span>
            <span>
              <strong className="font-bold text-slate-900 dark:text-white">
                {c.trustSignupStrong}
              </strong>{" "}
              {c.trustSignupRest}
            </span>
          </li>
          <li className={pillClass}>
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-sky-500/12 text-blue-700 dark:bg-sky-400/20 dark:text-sky-300">
              <Landmark aria-hidden="true" className="size-3.5" />
            </span>
            <span>{c.trustRails}</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
