import { useLiveRates } from "@/hooks/use-live-rates";
import * as Accordion from "@radix-ui/react-accordion";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, Search, X } from "lucide-react";
import { useState } from "react";

import { landingContent, txt, type FaqItem } from "@/content/landingContent";
import { useSiteContent } from "@/hooks/use-site-content";
import { cn } from "@/lib/utils";

import { useLandingText } from "./landing-hooks";
import { LandingSection, Reveal, SectionHeader } from "./landing-primitives";
import { glassClass } from "./landing-styles";

const { faq } = landingContent;
/** Unconfirmed answers ("todo") never reach the live site. In development they show with a badge. */
const extraItems = faq.extraItems.filter((item) => item.status === "live" || import.meta.env.DEV);

function FaqColumn({ items }: { items: FaqItem[] }) {
  const t = useLandingText();
  if (items.length === 0) return null;
  return (
    <Accordion.Root
      type="single"
      collapsible
      className={cn(glassClass, "divide-y divide-border/60 self-start px-2 sm:px-3")}
    >
      {items.map((item) => (
        <Accordion.Item key={item.id} value={item.id} className="px-3 sm:px-4">
          <Accordion.Header>
            <Accordion.Trigger className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg py-3 text-left text-sm font-semibold text-foreground transition hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-[15px]">
              <span className="flex flex-wrap items-center gap-2">
                {t(item.question)}
                {item.status === "todo" ? (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-800 uppercase dark:text-amber-300">
                    {t(faq.todoBadge)}
                  </span>
                ) : null}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground transition-transform duration-300 group-data-[state=open]:rotate-180"
              />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="overflow-hidden text-sm leading-relaxed text-muted-foreground data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down motion-reduce:animate-none">
            <p className="pb-4">{t(item.answer)}</p>
            {item.status === "todo" && item.todoNote ? (
              <p className="-mt-2 pb-4 text-xs text-amber-800 dark:text-amber-300">
                {item.todoNote}
              </p>
            ) : null}
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}

/**
 * The homepage's questions, read from the same site content as the homepage so both pages always
 * give the same answers, followed by the questions only this page asks, with instant live search.
 */
export function LandingFaq() {
  const rates = useLiveRates();
  const t = useLandingText();
  const { content } = useSiteContent();
  const [query, setQuery] = useState("");
  const titleId = `${faq.id}-title`;

  const allItems: FaqItem[] = [
    ...content.faqs.map((entry) => ({
      id: entry.id,
      question: txt(entry.q),
      answer: txt(rates.text(entry.a)),
      status: "live" as const,
    })),
    ...extraItems,
  ];

  const normalized = query.trim().toLowerCase();
  const items = normalized
    ? allItems.filter(
        (item) =>
          t(item.question).toLowerCase().includes(normalized) ||
          t(item.answer).toLowerCase().includes(normalized),
      )
    : allItems;
  const half = Math.ceil(items.length / 2);

  return (
    <LandingSection id={faq.id} labelledBy={titleId}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <SectionHeader id={titleId} align="start" eyebrow={t(faq.eyebrow)} title={t(faq.title)} />
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(faq.searchPlaceholder)}
              aria-label={t(faq.searchPlaceholder)}
              className="h-9 w-full appearance-none rounded-full border border-border/80 bg-card pr-8 pl-8.5 text-xs text-foreground shadow-xs transition placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-ring/30 focus:outline-none sm:w-52 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t(faq.clearSearch)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-muted-foreground transition hover:text-foreground"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {t(faq.helpPrompt)}{" "}
            <Link
              to="/help"
              className="inline-flex items-center gap-1 rounded-md font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {t(faq.contactLabel)}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </p>
        </div>
      </div>

      <Reveal>
        {items.length === 0 ? (
          <div
            className={cn(
              glassClass,
              "mt-5 flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-muted-foreground",
            )}
          >
            <span>{t(faq.noMatches)}</span>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="cursor-pointer rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:text-primary"
            >
              {t(faq.clearSearch)}
            </button>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 lg:grid-cols-2 lg:gap-5">
            <FaqColumn items={items.slice(0, half)} />
            <FaqColumn items={items.slice(half)} />
          </div>
        )}
      </Reveal>
    </LandingSection>
  );
}
