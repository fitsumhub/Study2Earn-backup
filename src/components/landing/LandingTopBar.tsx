import { Link } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { landingContent } from "@/content/landingContent";
import { useLang } from "@/hooks/use-lang";
import { useTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";

import { scrollToSection, scrollToTop, useLandingText, type RegisterSearch } from "./landing-hooks";
import { primaryButtonClass, secondaryButtonClass } from "./landing-styles";

const { nav, howItWorks } = landingContent;

/**
 * Sticky bar that appears once the visitor scrolls past the sign-in card. Includes scroll-spy
 * active link highlighting, reading progress line, EN/አማ switcher, and theme toggle.
 */
export function LandingTopBar({
  logo,
  registerSearch,
}: {
  logo: ReactNode;
  registerSearch: RegisterSearch;
}) {
  const t = useLandingText();
  const { isDark, toggleTheme } = useTheme();
  const { lang, setLang } = useLang();
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [activeId, setActiveId] = useState<string>("");
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const start = document.getElementById(howItWorks.id);
      setVisible(start ? start.getBoundingClientRect().top < window.innerHeight * 0.35 : false);
      const range = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = range > 0 ? Math.min(1, Math.max(0, window.scrollY / range)) : 0;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${ratio})`;

      let current = "";
      for (const link of nav.links) {
        const el = document.getElementById(link.id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.38) {
          current = link.id;
        }
      }
      setActiveId(current);
    };
    const onChange = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onChange, { passive: true });
    window.addEventListener("resize", onChange);
    return () => {
      window.removeEventListener("scroll", onChange);
      window.removeEventListener("resize", onChange);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const showDark = mounted && isDark;
  const showLang = mounted ? lang : "en";

  return (
    <header
      inert={!visible}
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300 ease-out",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-full opacity-0",
      )}
    >
      <div className="mx-auto mt-2 w-[calc(100%-1rem)] max-w-[calc(1160px+5rem)] sm:w-[calc(100%-3rem)]">
        <div className="relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-border/70 bg-card/90 px-3 py-2 shadow-lg shadow-black/5 backdrop-blur-xl sm:px-4">
          <button
            type="button"
            onClick={scrollToTop}
            className="hidden shrink-0 cursor-pointer text-left focus-visible:outline-none sm:block"
          >
            {logo}
          </button>
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary font-serif text-sm font-bold text-primary-foreground shadow-md shadow-primary/30 sm:hidden"
          >
            S
          </span>

          <nav aria-label={t(nav.ariaLabel)} className="hidden items-center gap-0.5 lg:flex">
            {nav.links.map((link) => {
              const active = activeId === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  aria-current={active ? "location" : undefined}
                  onClick={() => scrollToSection(link.id)}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    active
                      ? "bg-primary/12 text-primary"
                      : "text-muted-foreground hover:bg-background hover:text-foreground",
                  )}
                >
                  {t(link.label)}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setLang(showLang === "en" ? "am" : "en")}
              aria-label={t(nav.switchLang)}
              className="inline-flex h-8 cursor-pointer items-center justify-center rounded-xl border border-border bg-background/80 px-2 text-[11px] font-bold text-muted-foreground transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {showLang === "en" ? "አማ" : "EN"}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={showDark ? t(nav.toLight) : t(nav.toDark)}
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-xl border border-border bg-background/80 text-muted-foreground transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {showDark ? (
                <Sun aria-hidden="true" className="size-4 text-amber-400" />
              ) : (
                <Moon aria-hidden="true" className="size-4" />
              )}
            </button>
            <button
              type="button"
              onClick={scrollToTop}
              className={cn(secondaryButtonClass, "h-9 px-3 text-xs")}
            >
              {t(nav.signIn)}
            </button>
            <Link
              to="/register"
              search={registerSearch}
              className={cn(primaryButtonClass, "h-9 px-3 text-xs")}
            >
              {t(nav.getStarted)}
            </Link>
          </div>

          <div
            ref={progressRef}
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </div>
    </header>
  );
}
