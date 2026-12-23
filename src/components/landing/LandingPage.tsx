import { ArrowUp } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { scrollToTop, useLandingText, type RegisterSearch } from "./landing-hooks";
import { LandingAiStudy } from "./LandingAiStudy";
import { LandingDevices } from "./LandingDevices";
import { LandingEarn } from "./LandingEarn";
import { LandingFaq } from "./LandingFaq";
import { LandingFinalCta } from "./LandingFinalCta";
import { LandingFooter } from "./LandingFooter";
import { LandingHowItWorks } from "./LandingHowItWorks";
import { LandingLeaderboard } from "./LandingLeaderboard";
import { LandingLibrary } from "./LandingLibrary";
import { LandingMockExams } from "./LandingMockExams";
import { LandingMoreTools } from "./LandingMoreTools";
import { LandingTopBar } from "./LandingTopBar";
import { LandingUniversityStrip } from "./LandingUniversityStrip";

import { landingContent } from "@/content/landingContent";

/** Unobtrusive floating button to jump back up to the sign-in card once far down the page. */
function BackToTopButton() {
  const t = useLandingText();
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const range = document.documentElement.scrollHeight - window.innerHeight;
      setShow(range > 400 && window.scrollY > range * 0.45);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label={t(landingContent.nav.signIn)}
      inert={!show}
      className={cn(
        "fixed right-4 bottom-5 z-40 inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 bg-card/95 px-3.5 text-xs font-semibold text-foreground shadow-lg backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:right-6",
        show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
      )}
    >
      <ArrowUp aria-hidden="true" className="size-3.5 text-primary" />
      <span className="hidden sm:inline">{t(landingContent.nav.signIn)}</span>
    </button>
  );
}

/**
 * Sections under the sign-in card on /login. Together they explain the whole site: how it works,
 * the Library, Mock Exams, AI Study, earning and withdrawing, the leaderboard, phone and laptop,
 * questions, and a closing call to action. All copy lives in src/content/landingContent.ts.
 */
export function LandingPage({
  logo,
  registerSearch,
  onDemoLogin,
  legalNote,
}: {
  logo: ReactNode;
  registerSearch: RegisterSearch;
  onDemoLogin?: () => void;
  legalNote?: ReactNode;
}) {
  return (
    <>
      {/* Outside the isolated wrapper below, so its z-index stays above the sign-in hero. */}
      <LandingTopBar logo={logo} registerSearch={registerSearch} />
      <div className="relative isolate w-full">
        {/* Solid surface under the sections: the campus photo behind the sign-in hero fades out here. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="h-56 bg-linear-to-b from-transparent to-background" />
          {/* The shadow repeats the colour under overscroll without adding scroll height. */}
          <div className="absolute inset-x-0 top-56 bottom-0 bg-background shadow-[0_160px_0_0_var(--background)]" />
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-[18%] -left-48 size-[36rem] rounded-full bg-primary/6 blur-3xl" />
            <div className="absolute top-[52%] -right-48 size-[36rem] rounded-full bg-amber-500/6 blur-3xl" />
          </div>
        </div>
        <LandingUniversityStrip />
        <LandingHowItWorks />
        <LandingLibrary />
        <LandingMockExams />
        <LandingAiStudy />
        <LandingEarn />
        <LandingLeaderboard />
        <LandingMoreTools />
        <LandingDevices />
        <LandingFaq />
        <LandingFinalCta registerSearch={registerSearch} onDemoLogin={onDemoLogin} />
        <LandingFooter logo={logo} legalNote={legalNote} />
      </div>
      <BackToTopButton />
    </>
  );
}
