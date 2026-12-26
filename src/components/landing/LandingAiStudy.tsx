import * as Tabs from "@radix-ui/react-tabs";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";

import { landingContent, type AiStudyTab } from "@/content/landingContent";
import { cn } from "@/lib/utils";

import {
  CheatSheetMock,
  FillBlanksMock,
  FlashcardMock,
  NotesMock,
  PodcastMock,
  QuizMock,
  SourceNotesMock,
  TutorMock,
  UploadMock,
  WrittenMock,
} from "./landing-ai-study-mocks";
import { useInView, useLandingText, usePrefersReducedMotion, useTilt } from "./landing-hooks";
import { landingIcon } from "./landing-icons";
import { LandingSection, Reveal, SampleBadge, SectionHeader } from "./landing-primitives";
import { glassClass, secondaryButtonClass } from "./landing-styles";

const { aiStudy } = landingContent;
const AUTO_ROTATE_MS = 5000;
const REST_X = 4;
const REST_Y = -5;
const panelClass = "s2e-3d focus-visible:outline-none lg:my-auto";

/** Icon tint accents aligned with the real StudySetDetailWorkspace tab palette. */
const TAB_ACCENT: Record<string, string> = {
  upload: "bg-primary/10 text-primary",
  notes: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
  flashcards: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  quiz: "bg-purple-500/12 text-purple-600 dark:text-purple-400",
  cheatsheet: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  written: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  fillblanks: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
  tutor: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  podcast: "bg-pink-500/12 text-pink-600 dark:text-pink-400",
  sources: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
};

/**
 * AI Study: balanced 10-tab tour matching the real `/ai-study` workspace (Upload + all 9 Study Set
 * tools), with symmetric column heights, prev/next stepping, and auto-advance indicator.
 */
export function LandingAiStudy() {
  const t = useLandingText();
  const tabs = aiStudy.tabs;
  const mocks = aiStudy.mocks;
  const [active, setActive] = useState<string>(tabs[0].id);
  const [picked, setPicked] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const [stageRef, inView] = useInView<HTMLDivElement>(0.4);
  const windowRef = useTilt<HTMLDivElement>(5, REST_X, REST_Y);
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === active),
  );
  const activeTab = tabs[activeIndex] ?? tabs[0];
  const titleId = `${aiStudy.id}-title`;

  useEffect(() => {
    if (picked || reduceMotion || !inView) return;
    const timer = window.setInterval(() => {
      setActive((current) => {
        const index = tabs.findIndex((tab) => tab.id === current);
        return tabs[(index + 1) % tabs.length].id;
      });
    }, AUTO_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [picked, reduceMotion, inView, tabs]);

  const step = (delta: number) => {
    setPicked(true);
    setActive(tabs[(activeIndex + delta + tabs.length) % tabs.length].id);
  };

  const restStyle = {
    "--s2e-rx": `${REST_X}deg`,
    "--s2e-ry": `${REST_Y}deg`,
  } as CSSProperties;

  return (
    <LandingSection id={aiStudy.id} labelledBy={titleId}>
      <Tabs.Root
        value={active}
        onValueChange={(value) => {
          setActive(value);
          setPicked(true);
        }}
        className="grid gap-6 lg:grid-cols-[minmax(0,412px)_minmax(0,1fr)] lg:items-stretch lg:gap-10"
      >
        <div className="flex min-w-0 flex-col">
          <SectionHeader
            id={titleId}
            align="start"
            eyebrow={t(aiStudy.eyebrow)}
            title={t(aiStudy.title)}
            subtitle={t(aiStudy.subtitle)}
          />
          <Tabs.List
            aria-label={t(aiStudy.eyebrow)}
            className={cn(
              glassClass,
              "mt-4 grid grid-cols-2 gap-1 p-1.5 sm:grid-cols-5 lg:grid-cols-2",
            )}
          >
            {tabs.map((tab) => (
              <TourTrigger key={tab.id} tab={tab} />
            ))}
          </Tabs.List>
          <div className="mt-auto hidden items-center gap-3 pt-4 lg:flex">
            <Link to="/ai-study" className={cn(secondaryButtonClass, "h-10 shrink-0 px-4 text-xs")}>
              {t(aiStudy.open)}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
            {!picked ? (
              <p className="text-xs leading-snug text-muted-foreground">{t(aiStudy.autoNote)}</p>
            ) : null}
          </div>
        </div>

        <div ref={stageRef} className="s2e-stage flex min-w-0 flex-col">
          <Reveal className="flex h-full flex-col">
            <div
              ref={windowRef}
              style={restStyle}
              className={cn(
                "s2e-stage-window relative flex flex-1 flex-col p-4 sm:p-5 lg:min-h-[26rem]",
                glassClass,
                "s2e-tilt s2e-glare",
              )}
            >
              <div className="relative mb-3 border-b border-border/60 pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="hidden shrink-0 items-center gap-1.5 sm:flex"
                      aria-hidden="true"
                    >
                      <span className="size-2.5 rounded-full bg-rose-400/80" />
                      <span className="size-2.5 rounded-full bg-amber-400/80" />
                      <span className="size-2.5 rounded-full bg-emerald-400/80" />
                    </div>
                    <p className="truncate text-xs font-semibold text-foreground">
                      {t(activeTab.label)}
                    </p>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                      {activeIndex + 1}/{tabs.length}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => step(-1)}
                      aria-label={t(aiStudy.prevTool)}
                      className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-background/80 text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <ChevronLeft aria-hidden="true" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => step(1)}
                      aria-label={t(aiStudy.nextTool)}
                      className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-background/80 text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <ChevronRight aria-hidden="true" className="size-3.5" />
                    </button>
                    <SampleBadge />
                  </div>
                </div>
                <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
                  {t(activeTab.description)}
                </p>
                {!picked && !reduceMotion && inView ? (
                  <span
                    key={active}
                    aria-hidden="true"
                    className="s2e-tab-progress pointer-events-none absolute inset-x-0 -bottom-px h-[2px] origin-left rounded-full bg-primary/80"
                    style={{ animationDuration: `${AUTO_ROTATE_MS}ms` }}
                  />
                ) : null}
              </div>

              <Tabs.Content value="upload" className={panelClass}>
                <UploadMock m={mocks.upload} />
              </Tabs.Content>
              <Tabs.Content value="notes" className={panelClass}>
                <NotesMock m={mocks.notes} />
              </Tabs.Content>
              <Tabs.Content value="flashcards" className={panelClass}>
                <FlashcardMock m={mocks.flashcards} />
              </Tabs.Content>
              <Tabs.Content value="quiz" className={panelClass}>
                <QuizMock m={mocks.quiz} />
              </Tabs.Content>
              <Tabs.Content value="cheatsheet" className={panelClass}>
                <CheatSheetMock m={mocks.cheatsheet} />
              </Tabs.Content>
              <Tabs.Content value="written" className={panelClass}>
                <WrittenMock m={mocks.written} />
              </Tabs.Content>
              <Tabs.Content value="fillblanks" className={panelClass}>
                <FillBlanksMock m={mocks.fillblanks} />
              </Tabs.Content>
              <Tabs.Content value="tutor" className={panelClass}>
                <TutorMock m={mocks.tutor} />
              </Tabs.Content>
              <Tabs.Content value="podcast" className={panelClass}>
                <PodcastMock m={mocks.podcast} />
              </Tabs.Content>
              <Tabs.Content value="sources" className={panelClass}>
                <SourceNotesMock m={mocks.sources} />
              </Tabs.Content>
            </div>
          </Reveal>

          <Link to="/ai-study" className={cn(secondaryButtonClass, "mt-4 lg:hidden")}>
            {t(aiStudy.open)}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </Tabs.Root>
    </LandingSection>
  );
}

function TourTrigger({ tab }: { tab: AiStudyTab }) {
  const t = useLandingText();
  const Icon = landingIcon(tab.icon);
  return (
    <Tabs.Trigger
      value={tab.id}
      className="group flex min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-transparent px-2 py-1.5 text-left text-muted-foreground transition hover:bg-background/80 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=active]:border-primary/25 data-[state=active]:bg-primary/8 data-[state=active]:text-foreground data-[state=active]:shadow-sm"
    >
      <span
        className={cn(
          "grid size-6.5 shrink-0 place-items-center rounded-lg transition group-data-[state=active]:bg-primary group-data-[state=active]:text-primary-foreground",
          TAB_ACCENT[tab.id] ?? "bg-primary/10 text-primary",
        )}
      >
        <Icon aria-hidden="true" className="size-3.5" />
      </span>
      <span className="min-w-0 truncate text-xs leading-tight font-semibold sm:text-[13px]">
        {t(tab.label)}
      </span>
    </Tabs.Trigger>
  );
}
