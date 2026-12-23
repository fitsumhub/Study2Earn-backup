import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useRef, type PointerEvent } from "react";

import { landingContent, type LocalText } from "@/content/landingContent";
import { useLang } from "@/hooks/use-lang";
import { cn } from "@/lib/utils";

import { useLandingText, type RegisterSearch } from "./landing-hooks";
import { LandingSection, Reveal } from "./landing-primitives";
import { glassClass, primaryButtonClass, secondaryButtonClass } from "./landing-styles";

const { finalCta } = landingContent;

// The demo button and its wording exist only on a dev server with VITE_ENABLE_DEMO="true".
// A production build folds this to false and drops both.
const DEMO_BUILD = import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === "true";

/** The language not on screen: Amharic under English, or English under Amharic. */
function useOtherLanguage() {
  const { isAmharic } = useLang();
  return (value: LocalText) =>
    isAmharic
      ? { text: value.en, lang: "en" }
      : { text: value.am, lang: value.am ? "am" : undefined };
}

/** Closing call to action, in English and Amharic, over a pointer-lit perspective floor grid. */
export function LandingFinalCta({
  registerSearch,
  onDemoLogin,
}: {
  registerSearch: RegisterSearch;
  /** Only passed by a development build with the demo flag on. */
  onDemoLogin?: () => void;
}) {
  const t = useLandingText();
  const other = useOtherLanguage();
  const cardRef = useRef<HTMLDivElement>(null);
  const titleId = `${finalCta.id}-title`;
  const otherTitle = other(finalCta.title);
  const otherSubtitle = other(finalCta.subtitle);
  const otherPrimary = other(finalCta.primary);

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el || event.pointerType === "touch") return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--cta-x", `${((event.clientX - rect.left) / rect.width) * 100}%`);
    el.style.setProperty("--cta-y", `${((event.clientY - rect.top) / rect.height) * 100}%`);
  };

  return (
    <LandingSection id={finalCta.id} labelledBy={titleId}>
      <Reveal>
        <div
          ref={cardRef}
          onPointerMove={onMove}
          className={cn(
            glassClass,
            "group/cta relative overflow-hidden px-5 py-7 text-center sm:px-10 sm:py-8",
          )}
        >
          <div
            aria-hidden="true"
            className="s2e-floor pointer-events-none absolute inset-x-0 bottom-0 h-2/3"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 left-1/2 size-80 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/cta:opacity-100 motion-reduce:hidden"
            style={{
              background:
                "radial-gradient(360px circle at var(--cta-x, 50%) var(--cta-y, 50%), color-mix(in oklab, var(--primary) 12%, transparent), transparent 70%)",
            }}
          />

          <div className="relative">
            <h2
              id={titleId}
              className="font-serif text-[1.75rem] leading-[1.1] font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-[2.75rem]"
            >
              <span className="block">{t(finalCta.title)}</span>{" "}
              {otherTitle.text ? (
                <span
                  lang={otherTitle.lang}
                  className="mt-2 block text-lg leading-snug text-primary sm:text-xl lg:text-2xl"
                >
                  {otherTitle.text}
                </span>
              ) : null}
            </h2>
            <p className="mt-3 text-base text-muted-foreground sm:text-lg">
              {t(finalCta.subtitle)}
              {otherSubtitle.text ? (
                <>
                  {" "}
                  <span lang={otherSubtitle.lang} className="font-semibold text-foreground/80">
                    {otherSubtitle.text}
                  </span>
                </>
              ) : null}
            </p>

            <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/register"
                search={registerSearch}
                className={cn(
                  primaryButtonClass,
                  "h-auto min-h-12 w-full flex-col gap-0 px-6 py-2 leading-tight sm:w-auto",
                )}
              >
                <span className="inline-flex items-center gap-2">
                  {t(finalCta.primary)}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </span>
                {otherPrimary.text ? (
                  <span lang={otherPrimary.lang} className="text-xs font-medium opacity-90">
                    {otherPrimary.text}
                  </span>
                ) : null}
              </Link>
              {DEMO_BUILD && onDemoLogin ? (
                <button
                  type="button"
                  onClick={onDemoLogin}
                  className={cn(secondaryButtonClass, "h-12 w-full px-6 text-sm sm:w-auto")}
                >
                  Try the demo workspace
                </button>
              ) : null}
            </div>
            {DEMO_BUILD && onDemoLogin ? (
              <p className="mt-3 text-xs text-muted-foreground">
                The demo workspace uses sample data. No account needed.
              </p>
            ) : null}
          </div>
        </div>
      </Reveal>
    </LandingSection>
  );
}
