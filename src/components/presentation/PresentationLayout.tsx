import { ChevronLeft, ChevronRight, Keyboard, X } from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { flushSync } from "react-dom";

import { SLIDES_META, TOTAL_SLIDES } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";
import "./deck-fonts.css";
import "./presentation.css";
import "./presentation-layout.css";
import { playEntrance, playReveal } from "./deck-entrance";
import { usePanelFocus } from "./deck-focus";
import { DeckLayoutProvider, PRINT_LAYOUT, useMeasuredDeckLayout } from "./deck-layout";
import {
  ALL_STEPS,
  DeckMotionProvider,
  finishDeckAnimations,
  MOTION_STORAGE_KEY,
  useSystemReducedMotion,
  type DeckMotion,
  type MotionJobs,
} from "./deck-motion";
import { useSwipeNavigation } from "./deck-swipe";
import {
  DECK_BG_STORAGE_KEY,
  DECK_BOOKMARKS_STORAGE_KEY,
  DECK_FONT_STORAGE_KEY,
  DECK_STRIPE_STORAGE_KEY,
  DECK_THEME_STORAGE_KEY,
  DeckThemeProvider,
  isValidDeckBg,
  isValidDeckFont,
  isValidDeckTheme,
  type DeckBgId,
  type DeckFontId,
  type DeckThemeId,
} from "./deck-theme";
import { presentationTimer } from "./presentation-timer-store";
import { PresentationToolbar } from "./PresentationToolbar";
import { SharedSceneHost } from "./SharedSceneHost";
import { SlideAnnotationLayer } from "./SlideAnnotationLayer";
import { SlideOverview } from "./SlideOverview";
import { SlideProgress } from "./SlideProgress";
import { SlideRenderer } from "./SlideRenderer";
import { SpeakerNotes } from "./SpeakerNotes";
import { ThemeStudioPopover } from "./ThemeStudioPopover";

const SESSION_KEY = "s2e-presentation-slide";
/** The slide push takes 520 ms. After this the outgoing slide is dropped in any case. */
const TRANSITION_TIMEOUT_MS = 700;
const ARROW_SCROLL_PX = 140;
const NO_JOBS: MotionJobs = new Map();

/** Toolbar, laser and notes changes re-render the layout, but not the slide itself. */
const Slide = memo(SlideRenderer);

/** Clicks on these controls do their own job, so they do not advance the slide. */
const INTERACTIVE_SELECTOR =
  "a, button, input, select, textarea, label, summary, [contenteditable='true'], [role='button'], [role='tab'], [role='switch'], [role='slider'], [role='checkbox'], [role='radio'], [data-no-advance]";

function parseInitialSlide(): number {
  if (typeof window === "undefined") return 0;
  const hashMatch = /^#slide-(\d+)$/.exec(window.location.hash);
  if (hashMatch) {
    const n = Number(hashMatch[1]) - 1;
    if (n >= 0 && n < TOTAL_SLIDES) return n;
  }
  try {
    const saved = Number(sessionStorage.getItem(SESSION_KEY));
    if (Number.isInteger(saved) && saved >= 0 && saved < TOTAL_SLIDES) return saved;
  } catch {
    // ignore storage errors
  }
  return 0;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

const SHORTCUTS = [
  { keys: "→ / Space / Click", desc: "Reveal the next point, or go to the next slide" },
  { keys: "← / PageUp", desc: "Hide the last point, or go to the previous slide" },
  { keys: "Home / End", desc: "Jump to first or last slide" },
  { keys: "T", desc: "Open Theme Studio (Dark, White, Classic, Royal)" },
  { keys: "L", desc: "Toggle laser pointer" },
  { keys: "D / C", desc: "Toggle draw pen / clear slide ink" },
  { keys: "B", desc: "Pin / bookmark the current slide" },
  { keys: "P", desc: "Print or export slide as PDF" },
  { keys: "A", desc: "Animations on / off" },
  { keys: "F", desc: "Toggle fullscreen" },
  { keys: "O / G", desc: "Toggle slide overview" },
  { keys: "N", desc: "Toggle speaker notes" },
  { keys: "Esc", desc: "Close overlays / exit tools" },
  { keys: "?", desc: "Show / hide shortcuts" },
];

/** Round back and next buttons beside the stage on large screens. */
function StageButton({
  side,
  disabled,
  onClick,
}: {
  side: "left" | "right";
  disabled: boolean;
  onClick: () => void;
}) {
  const left = side === "left";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={left ? "Previous step or slide" : "Next step or slide"}
      title={left ? "Previous (←)" : "Next (→ / Space)"}
      style={{
        borderColor: "var(--deck-chrome-border)",
        background: "var(--deck-nav-btn-bg)",
        color: "var(--deck-nav-btn-text)",
      }}
      className={cn(
        "s2e-deck-chrome absolute top-1/2 z-20 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full border opacity-75 shadow-lg backdrop-blur-sm transition hover:opacity-100 active:scale-95 disabled:pointer-events-none disabled:opacity-0",
        left ? "left-3" : "right-3",
      )}
    >
      {left ? <ChevronLeft className="size-5" /> : <ChevronRight className="size-5" />}
    </button>
  );
}

export function PresentationLayout() {
  const [currentIndex, setCurrentIndex] = useState(0);
  /** How the current slide was reached. Null for the first slide, which has nothing to push away. */
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  /** The slide that is leaving, kept on screen until the push has finished. */
  const [outgoing, setOutgoing] = useState<{ index: number; step: number; view: number } | null>(
    null,
  );
  const [hydrated, setHydrated] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showThemes, setShowThemes] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [laserActive, setLaserActive] = useState(false);
  const [drawActive, setDrawActive] = useState(false);
  const [clearSignal, setClearSignal] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [view, setViewState] = useState(0);
  const [maxView, setMaxView] = useState(0);
  /** True after going back: what opens is shown finished. */
  const [instant, setInstant] = useState(false);
  const [motionPref, setMotionPref] = useState<"on" | "off">("on");

  const [themeId, setThemeIdState] = useState<DeckThemeId>("signature");
  const [fontId, setFontIdState] = useState<DeckFontId>("editorial");
  const [bgId, setBgIdState] = useState<DeckBgId>("grid");
  const [showStripe, setShowStripeState] = useState(true);
  const [bookmarks, setBookmarks] = useState<number[]>([]);

  const reducedMotion = useSystemReducedMotion();
  const animationsOn = !reducedMotion && motionPref === "on";

  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const currentIndexRef = useRef(0);
  const [jobs] = useState<MotionJobs>(() => new Map());

  const { layout: measuredLayout, measured } = useMeasuredDeckLayout(stageRef);
  const layout = printing ? PRINT_LAYOUT : measuredLayout;
  const flow = layout.mode === "flow";
  // Portrait phones and tablets are for reading: every point shows at once and Next changes slide.
  const revealsOn = animationsOn && !flow && !printing;
  const ready = hydrated && measured;

  // Mirrors of the step and view, so key, click and swipe handlers always read the latest ones.
  const stepRef = useRef(0);
  const maxStepRef = useRef(0);
  const viewRef = useRef(0);
  const maxViewRef = useRef(0);
  /** Counts slide changes, so each visit plays its entrance once. */
  const visitRef = useRef(1);
  const playedVisitRef = useRef(0);
  const shownStepRef = useRef(0);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  const applyStep = useCallback((next: number) => {
    stepRef.current = next;
    setStep(next);
  }, []);

  const applyView = useCallback((next: number) => {
    viewRef.current = next;
    setViewState(next);
  }, []);

  const setThemeId = useCallback((next: DeckThemeId) => {
    setThemeIdState(next);
    try {
      localStorage.setItem(DECK_THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setFontId = useCallback((next: DeckFontId) => {
    setFontIdState(next);
    try {
      localStorage.setItem(DECK_FONT_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setBgId = useCallback((next: DeckBgId) => {
    setBgIdState(next);
    try {
      localStorage.setItem(DECK_BG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setShowStripe = useCallback((next: boolean) => {
    setShowStripeState(next);
    try {
      localStorage.setItem(DECK_STRIPE_STORAGE_KEY, next ? "on" : "off");
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleBookmark = useCallback((slideIndex: number) => {
    setBookmarks((prev) => {
      const exists = prev.includes(slideIndex);
      const next = exists
        ? prev.filter((i) => i !== slideIndex)
        : [...prev, slideIndex].sort((a, b) => a - b);
      try {
        localStorage.setItem(DECK_BOOKMARKS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const resetAppearance = useCallback(() => {
    setThemeId("signature");
    setFontId("editorial");
    setBgId("grid");
    setShowStripe(true);
  }, [setBgId, setFontId, setShowStripe, setThemeId]);

  useEffect(() => {
    setCurrentIndex(parseInitialSlide());
    setHydrated(true);
    try {
      setMotionPref(localStorage.getItem(MOTION_STORAGE_KEY) === "off" ? "off" : "on");
      const savedTheme = localStorage.getItem(DECK_THEME_STORAGE_KEY);
      if (isValidDeckTheme(savedTheme)) setThemeIdState(savedTheme);
      const savedFont = localStorage.getItem(DECK_FONT_STORAGE_KEY);
      if (isValidDeckFont(savedFont)) setFontIdState(savedFont);
      const savedBg = localStorage.getItem(DECK_BG_STORAGE_KEY);
      if (isValidDeckBg(savedBg)) setBgIdState(savedBg);
      const savedStripe = localStorage.getItem(DECK_STRIPE_STORAGE_KEY);
      if (savedStripe === "off") setShowStripeState(false);
      const savedBookmarks = localStorage.getItem(DECK_BOOKMARKS_STORAGE_KEY);
      if (savedBookmarks) {
        const parsed = JSON.parse(savedBookmarks);
        if (Array.isArray(parsed)) {
          setBookmarks(
            parsed.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < TOTAL_SLIDES),
          );
        }
      }
    } catch {
      // ignore storage errors
    }
    const onHashChange = () => {
      const m = /^#slide-(\d+)$/.exec(window.location.hash);
      if (m) goToRef.current(Number(m[1]) - 1);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(SESSION_KEY, String(currentIndex));
      window.history.replaceState(null, "", `#slide-${currentIndex + 1}`);
    } catch {
      // ignore
    }
  }, [currentIndex, hydrated]);

  // Count this slide's reveal points once it has rendered. Going forward starts at 0;
  // going back starts fully shown, so Left always undoes the last point before leaving.
  useLayoutEffect(() => {
    if (!ready) return;
    let max = 0;
    if (revealsOn) {
      slideRef.current?.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
        const n = Number(el.dataset.reveal);
        if (Number.isFinite(n) && n > max) max = n;
      });
    }
    maxStepRef.current = max;
    setMaxStep(max);
    // Without reveals the step stays at "all", so turning a phone to landscape hides nothing.
    if (!revealsOn) applyStep(ALL_STEPS);
    else applyStep(stepRef.current >= ALL_STEPS ? max : Math.min(stepRef.current, max));
  }, [currentIndex, ready, revealsOn, applyStep]);

  // Some slides hold several views. Next steps through them on the stage; in flow mode their tabs do.
  useLayoutEffect(() => {
    if (!ready) return;
    const count = Number(
      slideRef.current?.querySelector<HTMLElement>("[data-views]")?.dataset.views ?? 1,
    );
    const last = flow ? 0 : count - 1;
    maxViewRef.current = last;
    setMaxView(last);
    if (viewRef.current >= count) applyView(last);
  }, [applyView, currentIndex, flow, ready]);

  // The content comes in when a slide is opened going forward. Going back shows it finished.
  useLayoutEffect(() => {
    if (!ready || playedVisitRef.current === visitRef.current) return;
    playedVisitRef.current = visitRef.current;
    shownStepRef.current = stepRef.current;
    if (animationsOn && direction !== "prev") {
      playEntrance(slideRef.current, revealsOn ? 0 : ALL_STEPS);
    }
  }, [animationsOn, currentIndex, direction, ready, revealsOn]);

  useLayoutEffect(() => {
    const before = shownStepRef.current;
    shownStepRef.current = step;
    if (revealsOn && step === before + 1) playReveal(slideRef.current, step);
  }, [revealsOn, step]);

  // A scrolled slide must not leave the next one scrolled.
  useLayoutEffect(() => {
    frameRef.current?.scrollTo({ top: 0 });
  }, [currentIndex]);

  useEffect(() => {
    if (!outgoing) return;
    const id = window.setTimeout(() => setOutgoing(null), TRANSITION_TIMEOUT_MS);
    return () => window.clearTimeout(id);
  }, [outgoing]);

  const goTo = useCallback(
    (next: number) => {
      const from = currentIndexRef.current;
      const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, next));
      if (!Number.isInteger(clamped) || clamped === from) return;
      const forward = clamped > from;
      finishDeckAnimations(frameRef.current, jobs);
      setOutgoing(revealsOn ? { index: from, step: stepRef.current, view: viewRef.current } : null);
      setDirection(forward ? "next" : "prev");
      setInstant(!forward);
      applyStep(forward ? 0 : ALL_STEPS);
      applyView(forward ? 0 : ALL_STEPS);
      visitRef.current += 1;
      currentIndexRef.current = clamped;
      setCurrentIndex(clamped);
    },
    [applyStep, applyView, jobs, revealsOn],
  );
  const goToRef = useRef(goTo);
  useEffect(() => {
    goToRef.current = goTo;
  }, [goTo]);

  /**
   * Right arrow, Space, click and swipe. While the slide is still arriving, the first press shows
   * it finished. After that, each press reveals the next point, opens the slide's next view, or
   * moves on to the next slide.
   */
  const nextBeat = useCallback(() => {
    if (finishDeckAnimations(frameRef.current, jobs)) return;
    if (stepRef.current < maxStepRef.current) {
      applyStep(stepRef.current + 1);
      return;
    }
    if (viewRef.current < maxViewRef.current) {
      setInstant(false);
      applyView(viewRef.current + 1);
      return;
    }
    goTo(currentIndexRef.current + 1);
  }, [applyStep, applyView, goTo, jobs]);

  /** Left arrow: close the last view, hide the last point, or move back to the previous slide. */
  const prevBeat = useCallback(() => {
    finishDeckAnimations(frameRef.current, jobs);
    if (maxViewRef.current > 0 && viewRef.current > 0) {
      setInstant(true);
      applyView(viewRef.current - 1);
      return;
    }
    if (maxStepRef.current > 0 && stepRef.current > 0) {
      applyStep(stepRef.current - 1);
      return;
    }
    goTo(currentIndexRef.current - 1);
  }, [applyStep, applyView, goTo, jobs]);

  /** A slide's own tabs open a view directly. */
  const openView = useCallback(
    (next: number) => {
      if (next === viewRef.current) return;
      finishDeckAnimations(frameRef.current, jobs);
      setInstant(false);
      applyView(next);
    },
    [applyView, jobs],
  );

  const helpRef = useRef<HTMLDivElement>(null);
  usePanelFocus(helpRef, showHelp, { modal: true });

  useSwipeNavigation(stageRef, {
    enabled: !laserActive && !drawActive && !showOverview && !showHelp && !showMore,
    onNext: nextBeat,
    onPrev: prevBeat,
  });

  const toggleMotion = useCallback(() => {
    if (reducedMotion) return;
    const next = motionPref === "on" ? "off" : "on";
    setMotionPref(next);
    try {
      localStorage.setItem(MOTION_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    // Turning animations on starts with every point visible, so the slide stays readable.
    if (next === "on") applyStep(ALL_STEPS);
    else finishDeckAnimations(frameRef.current, jobs);
  }, [applyStep, jobs, motionPref, reducedMotion]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (rootEl ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked by browser policy
    }
  }, [rootEl]);

  const handlePrint = useCallback(() => {
    setShowThemes(false);
    setShowHelp(false);
    setShowMore(false);
    setShowOverview(false);
    window.setTimeout(() => window.print(), 60);
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Print the finished slide at its design size, whatever is animating and however the page opened
  // the print dialog. flushSync, because the browser takes its picture right after this event.
  useEffect(() => {
    const onBeforePrint = () => {
      finishDeckAnimations(frameRef.current, jobs);
      flushSync(() => {
        setOutgoing(null);
        setPrinting(true);
      });
    };
    const onAfterPrint = () => setPrinting(false);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, [jobs]);

  useEffect(() => () => presentationTimer.reset(), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // The "More" sheet handles its own keys, including Escape.
      if (showMore) return;

      if (e.key === "Escape") {
        if (showHelp) {
          setShowHelp(false);
          return;
        }
        if (showThemes) {
          setShowThemes(false);
          return;
        }
        if (showOverview) {
          setShowOverview(false);
          return;
        }
        if (drawActive) {
          setDrawActive(false);
          return;
        }
        if (laserActive) {
          setLaserActive(false);
          return;
        }
        if (showNotes) {
          setShowNotes(false);
          return;
        }
        return;
      }

      if (showOverview && (e.key === "o" || e.key === "O" || e.key === "g" || e.key === "G")) {
        e.preventDefault();
        setShowOverview(false);
        return;
      }
      if (showOverview) return;

      switch (e.key) {
        case "ArrowRight":
        case "PageDown":
          e.preventDefault();
          nextBeat();
          break;
        case " ":
          if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)
            return;
          e.preventDefault();
          nextBeat();
          break;
        case "ArrowLeft":
        case "PageUp":
          e.preventDefault();
          prevBeat();
          break;
        case "ArrowDown":
        case "ArrowUp":
          if (!flow) break;
          e.preventDefault();
          frameRef.current?.scrollBy({
            top: e.key === "ArrowDown" ? ARROW_SCROLL_PX : -ARROW_SCROLL_PX,
            behavior: animationsOn ? "smooth" : "auto",
          });
          break;
        case "Home":
          e.preventDefault();
          goTo(0);
          break;
        case "End":
          e.preventDefault();
          goTo(TOTAL_SLIDES - 1);
          break;
        case "f":
        case "F":
          e.preventDefault();
          void toggleFullscreen();
          break;
        case "a":
        case "A":
          e.preventDefault();
          toggleMotion();
          break;
        case "t":
        case "T":
          e.preventDefault();
          setShowThemes((v) => !v);
          break;
        case "l":
        case "L":
          e.preventDefault();
          setDrawActive(false);
          setLaserActive((v) => !v);
          break;
        case "d":
        case "D":
          e.preventDefault();
          setLaserActive(false);
          setDrawActive((v) => !v);
          break;
        case "c":
        case "C":
          e.preventDefault();
          setClearSignal((v) => v + 1);
          break;
        case "b":
        case "B":
          e.preventDefault();
          toggleBookmark(currentIndex);
          break;
        case "p":
        case "P":
          e.preventDefault();
          handlePrint();
          break;
        case "o":
        case "O":
        case "g":
        case "G":
          e.preventDefault();
          setShowThemes(false);
          setShowOverview((v) => !v);
          break;
        case "n":
        case "N":
          e.preventDefault();
          setShowNotes((v) => !v);
          break;
        case "?":
          e.preventDefault();
          setShowHelp((v) => !v);
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    animationsOn,
    currentIndex,
    drawActive,
    flow,
    goTo,
    handlePrint,
    laserActive,
    nextBeat,
    prevBeat,
    showHelp,
    showMore,
    showNotes,
    showOverview,
    showThemes,
    toggleBookmark,
    toggleFullscreen,
    toggleMotion,
  ]);

  const handleStageClick = (e: MouseEvent<HTMLElement>) => {
    if (showOverview || showHelp || drawActive) return;
    if (showThemes) {
      if (e.target instanceof Element && e.target.closest("[data-no-advance]")) return;
      setShowThemes(false);
      return;
    }
    if (e.target instanceof Element && e.target.closest(INTERACTIVE_SELECTOR)) return;
    if (window.getSelection()?.toString()) return;
    // A tap while reading a scrolling slide, or to place the laser, is not "next".
    const byTouch = "pointerType" in e.nativeEvent && e.nativeEvent.pointerType === "touch";
    if (flow || (laserActive && byTouch)) return;
    nextBeat();
  };

  const activeSlide = SLIDES_META[currentIndex] ?? SLIDES_META[0];
  const motionValue = useMemo<DeckMotion>(
    () => ({
      step: revealsOn ? step : ALL_STEPS,
      animationsOn: animationsOn && !printing,
      instant,
      view,
      setView: openView,
      jobs,
    }),
    [animationsOn, instant, jobs, openView, printing, revealsOn, step, view],
  );
  const outgoingMotion = useMemo<DeckMotion>(
    () => ({
      step: outgoing?.step ?? 0,
      animationsOn: true,
      instant: true,
      view: outgoing?.view ?? 0,
      setView: () => {},
      jobs: NO_JOBS,
    }),
    [outgoing],
  );
  const themeValue = useMemo(
    () => ({
      themeId,
      fontId,
      bgId,
      showStripe,
      bookmarks,
      setThemeId,
      setFontId,
      setBgId,
      setShowStripe,
      toggleBookmark,
      resetAppearance,
    }),
    [
      bgId,
      bookmarks,
      fontId,
      resetAppearance,
      setBgId,
      setFontId,
      setShowStripe,
      setThemeId,
      showStripe,
      themeId,
      toggleBookmark,
    ],
  );
  const canPrev = currentIndex > 0 || (maxStep > 0 && step > 0) || (maxView > 0 && view > 0);
  const canNext = currentIndex < TOTAL_SLIDES - 1 || step < maxStep || view < maxView;

  // The leaving slide keeps its key, so React keeps its elements and it slides away as it was.
  const layers: { index: number; leaving: boolean; motion: DeckMotion }[] = [];
  if (outgoing && outgoing.index !== currentIndex) {
    layers.push({ index: outgoing.index, leaving: true, motion: outgoingMotion });
  }
  layers.push({ index: currentIndex, leaving: false, motion: motionValue });

  return (
    <DeckThemeProvider value={themeValue}>
      <div
        ref={setRootEl}
        data-motion={animationsOn && !printing ? "on" : "off"}
        data-deck-theme={themeId}
        data-deck-font={fontId}
        data-deck-bg={bgId}
        data-layout={layout.mode}
        data-toolbar={layout.toolbar}
        className="s2e-deck fixed inset-0 flex flex-col overflow-hidden bg-[var(--deck-root-bg)] text-[var(--deck-root-text)]"
      >
        <SlideProgress currentIndex={currentIndex} onSelect={goTo} />

        <main
          ref={stageRef}
          onClick={handleStageClick}
          data-laser={laserActive ? "on" : "off"}
          style={{ background: "var(--deck-stage-bg)" }}
          className="s2e-stage relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
        >
          {layout.toolbar === "full" && (
            <StageButton side="left" disabled={!canPrev} onClick={prevBeat} />
          )}

          <div
            ref={frameRef}
            className={cn(
              "relative shrink-0",
              flow ? "s2e-frame-flow s2e-deck-scroll" : "s2e-frame-stage",
              // Until the window has been measured the frame would be drawn at the wrong size.
              !ready && "invisible",
            )}
            style={
              flow
                ? undefined
                : { width: layout.canvasW * layout.scale, height: layout.canvasH * layout.scale }
            }
          >
            <div className="s2e-frame-content">
              <div
                className="s2e-canvas"
                style={
                  flow
                    ? undefined
                    : {
                        width: layout.canvasW,
                        height: layout.canvasH,
                        transform: layout.scale === 1 ? undefined : `scale(${layout.scale})`,
                      }
                }
              >
                <DeckLayoutProvider value={layout}>
                  {ready &&
                    layers.map(({ index, leaving, motion }) => (
                      <DeckMotionProvider key={SLIDES_META[index].slug} value={motion}>
                        <div
                          ref={leaving ? undefined : slideRef}
                          inert={leaving ? true : undefined}
                          onAnimationEnd={
                            leaving
                              ? (e) => {
                                  if (e.target === e.currentTarget) setOutgoing(null);
                                }
                              : undefined
                          }
                          className={cn(
                            "s2e-slide-layer",
                            direction && `s2e-slide-${leaving ? "exit" : "enter"}-${direction}`,
                          )}
                        >
                          <Slide meta={SLIDES_META[index]} />
                        </div>
                      </DeckMotionProvider>
                    ))}
                </DeckLayoutProvider>
              </div>

              <SlideAnnotationLayer
                slideKey={`${activeSlide.slug}-${layout.mode}`}
                canvasW={layout.canvasW}
                canvasH={layout.canvasH}
                followContent={flow}
                laserActive={laserActive}
                drawActive={drawActive}
                clearSignal={clearSignal}
                onExitDraw={() => setDrawActive(false)}
              />
            </div>
          </div>

          {layout.toolbar === "full" && (
            <StageButton side="right" disabled={!canNext} onClick={nextBeat} />
          )}
        </main>

        <SharedSceneHost scale={layout.scale} paused={showOverview || printing} />

        <ThemeStudioPopover open={showThemes} onClose={() => setShowThemes(false)} />

        <SpeakerNotes open={showNotes} slide={activeSlide} onClose={() => setShowNotes(false)} />

        <PresentationToolbar
          kind={layout.toolbar}
          sheetContainer={rootEl}
          moreOpen={showMore}
          onMoreOpenChange={setShowMore}
          currentIndex={currentIndex}
          slide={activeSlide}
          step={Math.min(step, maxStep) + Math.min(view, maxView)}
          maxStep={maxStep + maxView}
          isFullscreen={isFullscreen}
          showNotes={showNotes}
          showOverview={showOverview}
          showThemes={showThemes}
          laserActive={laserActive}
          drawActive={drawActive}
          canPrev={canPrev}
          canNext={canNext}
          motionOn={animationsOn}
          motionLocked={reducedMotion}
          onPrev={prevBeat}
          onNext={nextBeat}
          onToggleOverview={() => {
            setShowThemes(false);
            setShowOverview((v) => !v);
          }}
          onToggleNotes={() => setShowNotes((v) => !v)}
          onToggleThemes={() => setShowThemes((v) => !v)}
          onToggleLaser={() => {
            setDrawActive(false);
            setLaserActive((v) => !v);
          }}
          onToggleDraw={() => {
            setLaserActive(false);
            setDrawActive((v) => !v);
          }}
          onPrint={handlePrint}
          onToggleFullscreen={() => void toggleFullscreen()}
          onToggleHelp={() => setShowHelp((v) => !v)}
          onToggleMotion={toggleMotion}
        />

        <SlideOverview
          open={showOverview}
          currentIndex={currentIndex}
          onSelect={goTo}
          onClose={() => setShowOverview(false)}
        />

        {showHelp && (
          <div
            ref={helpRef}
            tabIndex={-1}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard shortcuts"
            onClick={() => setShowHelp(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-panel)] p-6 text-[var(--deck-chrome-text)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Keyboard className="size-5 text-[var(--deck-chrome-accent-text)]" />
                  <h2 className="font-serif text-lg font-bold">Keyboard Shortcuts</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHelp(false)}
                  className="rounded-lg p-1 text-[var(--deck-chrome-muted)] hover:bg-[var(--deck-chrome-hover)] hover:text-[var(--deck-chrome-text)]"
                  aria-label="Close keyboard shortcuts"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="max-h-[65vh] divide-y divide-[var(--deck-chrome-border)] overflow-y-auto s2e-deck-scroll">
                {SHORTCUTS.map((s) => (
                  <div
                    key={s.keys}
                    className="flex items-center justify-between gap-3 py-2 text-sm"
                  >
                    <span className="text-[var(--deck-chrome-sub)]">{s.desc}</span>
                    <kbd className="shrink-0 rounded-md border border-[var(--deck-chrome-border)] bg-[var(--deck-chrome-chip)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--deck-chrome-text)]">
                      {s.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </DeckThemeProvider>
  );
}
