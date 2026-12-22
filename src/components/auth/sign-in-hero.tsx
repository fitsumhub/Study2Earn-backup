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
  "inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 font-semibold shadow-2xs dark:border-white/15 dark:bg-slate-900/90";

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
      badgeClass: "bg-sky-500/15 text-sky-800 dark:bg-sky-400/20 dark:text-sky-200",
    },
    {
      num: "02",
      title: c.step2Title,
      detail: c.step2Detail,
      icon: Timer,
      badgeClass: "bg-amber-500/18 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200",
    },
    {
      num: "03",
      title: c.step3Title,
      detail: formatLoginText(c.step3Detail, { rate: config.xpPerEtb }),
      icon: Landmark,
      badgeClass: "bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200",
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
        className="pointer-events-none absolute -top-24 -right-24 size-[320px] rounded-full bg-gradient-to-br from-sky-300/20 via-blue-400/10 to-amber-300/15 blur-3xl dark:from-sky-500/12 dark:to-amber-500/10"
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
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-300" />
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

        {/* 3-Step Progression: horizontal snap scroll under 768px, 3-column grid on md+ */}
        <div className="space-y-1.5">
          <ol
            data-hero="steps"
            data-hero-anim
            style={rise(4)}
            className="s2e-hero-rise -mx-1 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0"
          >
            {steps.map((step) => (
              <li
                key={step.num}
                className="flex min-w-[196px] shrink-0 snap-start items-start gap-2.5 rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-2.5 shadow-2xs md:min-w-0 dark:border-white/12 dark:bg-slate-900/90"
              >
                <div
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-xl",
                    step.badgeClass,
                  )}
                >
                  <step.icon aria-hidden="true" className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs leading-snug font-bold text-slate-900 dark:text-white">
                    <span className="font-mono text-[10px] text-slate-600 dark:text-slate-300">
                      {step.num}
                    </span>{" "}
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-snug font-semibold text-slate-700 dark:text-slate-200">
                    {step.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          {onOpenPayouts ? (
            <div className="flex items-center justify-start md:justify-end">
              <button
                type="button"
                onClick={onOpenPayouts}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-bold text-primary underline decoration-primary/40 underline-offset-2 transition hover:bg-primary/8 hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
            <BadgeCheck
              aria-hidden="true"
              className="size-3.5 shrink-0 text-emerald-700 dark:text-emerald-400"
            />
            <span>
              <strong className="font-bold text-slate-900 dark:text-white">
                {c.trustFreeStrong}
              </strong>{" "}
              {c.trustFreeRest}
            </span>
          </li>
          <li className={pillClass}>
            <Sparkles
              aria-hidden="true"
              className="size-3.5 shrink-0 text-amber-700 dark:text-amber-300"
            />
            <span>
              <strong className="font-bold text-slate-900 dark:text-white">
                {c.trustSignupStrong}
              </strong>{" "}
              {c.trustSignupRest}
            </span>
          </li>
          <li className={pillClass}>
            <Landmark
              aria-hidden="true"
              className="size-3.5 shrink-0 text-blue-700 dark:text-sky-300"
            />
            <span>{c.trustRails}</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
