import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { landingContent } from "@/content/landingContent";
import { ETHIOPIAN_EXAM_UNIVERSITIES } from "@/lib/curriculum-question-engine";

import { useLandingText } from "./landing-hooks";

const { universities } = landingContent;

type CrestMeta = {
  abbr: string;
  city: string;
  primary: string;
  accent: string;
};

const CREST_META: Record<string, CrestMeta> = {
  aau: { abbr: "AAU", city: "Addis Ababa", primary: "#1D4ED8", accent: "#F59E0B" },
  aastu: { abbr: "AASTU", city: "Addis Ababa", primary: "#0F766E", accent: "#38BDF8" },
  ju: { abbr: "JU", city: "Jimma", primary: "#15803D", accent: "#EAB308" },
  bdu: { abbr: "BDU", city: "Bahir Dar", primary: "#1E40AF", accent: "#FACC15" },
  hu: { abbr: "HU", city: "Hawassa", primary: "#9F1239", accent: "#F59E0B" },
  mu: { abbr: "MU", city: "Mekelle", primary: "#334155", accent: "#F59E0B" },
  uog: { abbr: "UoG", city: "Gondar", primary: "#6D28D9", accent: "#FBBF24" },
  hru: { abbr: "HrU", city: "Haramaya", primary: "#166534", accent: "#F59E0B" },
  astu: { abbr: "ASTU", city: "Adama", primary: "#0369A1", accent: "#22D3EE" },
  amu: { abbr: "AMU", city: "Arba Minch", primary: "#0284C7", accent: "#10B981" },
  wsu: { abbr: "WSU", city: "Wolaita Sodo", primary: "#B91C1C", accent: "#FBBF24" },
  dmu: { abbr: "DMU", city: "Debre Markos", primary: "#4338CA", accent: "#34D399" },
};

const UNI_LIST = ETHIOPIAN_EXAM_UNIVERSITIES.filter((u) => u.id !== "moe-national").map((u) => ({
  id: u.id,
  name: u.name,
  logo: `/universities/${u.id}.png`,
  ...(CREST_META[u.id] ?? {
    abbr: u.short.slice(0, 4).toUpperCase(),
    city: "Ethiopia",
    primary: "#0F766E",
    accent: "#F59E0B",
  }),
}));

/** Real official university logo rendered inside a crisp circular badge, with monogram fallback. */
function UniversityLogo({
  src,
  alt,
  abbr,
  primary,
  accent,
}: {
  src: string;
  alt: string;
  abbr: string;
  primary: string;
  accent: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    const fontSize = abbr.length >= 5 ? 7.5 : abbr.length === 4 ? 8.5 : 10;
    return (
      <svg
        viewBox="0 0 36 36"
        aria-hidden="true"
        className="size-9 shrink-0 drop-shadow-xs transition-transform duration-300 group-hover/uni:scale-110"
      >
        <path
          d="M18 2.5L31 7.2v10.2c0 8.1-5.4 13.7-13 16.1C10.4 31.1 5 25.5 5 17.4V7.2L18 2.5z"
          fill={primary}
          stroke={accent}
          strokeWidth="1.5"
        />
        <text
          x="18"
          y="21"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={fontSize}
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          letterSpacing="-0.3"
        >
          {abbr}
        </text>
      </svg>
    );
  }

  return (
    <span
      className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full p-0.5 shadow-xs ring-1 ring-border/70 transition-transform duration-300 group-hover/uni:scale-110"
      style={{ backgroundColor: "#FFFFFF" }}
    >
      <img
        src={src}
        alt={alt}
        width={40}
        height={40}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="size-full object-contain"
      />
    </span>
  );
}

/** Seamless infinite horizontal strip of real Ethiopian university logos above How Study2Earn works. */
export function LandingUniversityStrip() {
  const t = useLandingText();
  const track = [...UNI_LIST, ...UNI_LIST];

  return (
    <section
      id={universities.id}
      aria-label={t(universities.ariaLabel)}
      className="relative z-10 mx-auto w-full max-w-[calc(1160px+5rem)] px-4 pt-6 pb-2 sm:px-6 lg:px-10 lg:pt-8"
    >
      <p className="mb-3.5 flex items-center justify-center gap-3 text-center text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
        <span aria-hidden="true" className="h-px w-8 bg-border" />
        {t(universities.eyebrow)}
        <span aria-hidden="true" className="h-px w-8 bg-border" />
      </p>

      <div className="s2e-marquee overflow-hidden py-1.5">
        <ul className="s2e-marquee-track flex w-max items-center gap-3 pr-3">
          {track.map((uni, index) => {
            const isDuplicate = index >= UNI_LIST.length;
            return (
              <li key={`${uni.id}-${index}`} aria-hidden={isDuplicate || undefined}>
                <Link
                  to="/exams"
                  tabIndex={isDuplicate ? -1 : undefined}
                  className="group/uni flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card px-3.5 py-2 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <UniversityLogo
                    src={uni.logo}
                    alt={isDuplicate ? "" : `${uni.name} logo`}
                    abbr={uni.abbr}
                    primary={uni.primary}
                    accent={uni.accent}
                  />
                  <div className="min-w-0">
                    <p className="text-xs leading-tight font-semibold whitespace-nowrap text-foreground group-hover/uni:text-primary">
                      {uni.name}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-tight whitespace-nowrap text-muted-foreground">
                      {uni.city}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
