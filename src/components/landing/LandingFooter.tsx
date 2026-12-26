import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { landingContent } from "@/content/landingContent";
import { cn } from "@/lib/utils";

import { useLandingText } from "./landing-hooks";
import { glassClass } from "./landing-styles";

const { footer } = landingContent;
const linkClass =
  "rounded-sm text-sm text-muted-foreground transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Site footer. Links with an empty href, and the social row while it is empty, are left out. */
export function LandingFooter({ logo, legalNote }: { logo: ReactNode; legalNote?: ReactNode }) {
  const t = useLandingText();
  const year = new Date().getFullYear();
  const columns = footer.columns
    .map((column) => ({ ...column, links: column.links.filter((link) => link.href) }))
    .filter((column) => column.links.length > 0);

  return (
    <footer className="relative z-10 mx-auto w-full max-w-[calc(1160px+5rem)] px-4 pt-2 pb-6 sm:px-6 lg:px-10">
      <div className={cn(glassClass, "p-5 sm:p-6")}>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
          <div>
            {logo}
            <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {t(footer.tagline)}
            </p>
          </div>

          <nav aria-label={t(footer.navLabel)} className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            {columns.map((column) => (
              <div key={column.title.en}>
                <h3 className="text-xs font-semibold tracking-wide text-foreground uppercase">
                  {t(column.title)}
                </h3>
                <ul className="mt-2.5 space-y-1.5">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link to={link.href} className={linkClass}>
                        {t(link.label)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {footer.social.length > 0 ? (
          <ul className="mt-5 flex flex-wrap gap-4">
            {footer.social.map((link) => (
              <li key={link.href}>
                <a href={link.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {t(link.label)}
                </a>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-4 flex flex-col gap-1.5 border-t border-border/60 pt-3.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p>
            © {year} Study2Earn. {t(footer.copyright)}
          </p>
          {legalNote ? <p className="text-muted-foreground">{legalNote}</p> : null}
        </div>
      </div>
    </footer>
  );
}
