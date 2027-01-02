import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { animate } from "motion/react";

export const REVEAL_SECONDS = 0.5;
export const COUNT_SECONDS = 1.2;
export const REVEAL_EASE_CSS = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Marks animations that bring a slide in. The first Next press finishes them (see below). */
export const ENTRANCE_ID = "s2e-entrance";

/** Step value that means "every reveal on this slide is shown". */
export const ALL_STEPS = Number.MAX_SAFE_INTEGER;

export const MOTION_STORAGE_KEY = "s2e-deck-motion";

/** Script-driven animations that are still running: how to finish each one, and when it would end. */
export type MotionJobs = Map<() => void, { entrance: boolean; endsAt: number }>;

export type DeckMotion = {
  /** Reveal clicks taken on the current slide. */
  step: number;
  /** False when animations are off (toolbar button or system reduced motion): everything shows at once. */
  animationsOn: boolean;
  /** True after going back: the slide or view opens finished, with nothing to wait for. */
  instant: boolean;
  /**
   * Which view of the slide is open, from 0. A slide has several when one of its elements carries
   * data-views="n" (the schema diagrams do). Next steps through them, with animations on or off.
   */
  view: number;
  setView: (view: number) => void;
  /** Calling an entry finishes that animation at once, so Next never has to wait. */
  jobs: MotionJobs;
};

/** Outside the deck (for example the slide thumbnails in the overview) everything is shown. */
const DeckMotionContext = createContext<DeckMotion>({
  step: ALL_STEPS,
  animationsOn: false,
  instant: true,
  view: 0,
  setView: () => {},
  jobs: new Map(),
});

export const DeckMotionProvider = DeckMotionContext.Provider;

/** The current reveal state. Call it at the top of a slide component. */
export function useDeckMotion(): DeckMotion {
  return useContext(DeckMotionContext);
}

function isShown(deck: DeckMotion, at: number) {
  return !deck.animationsOn || deck.step >= at;
}

/** Cards keep their smooth hover and press feedback next to the reveal transition. */
const HOVER_TRANSITIONS = [
  "translate",
  "scale",
  "box-shadow",
  "border-color",
  "background-color",
  "color",
]
  .map((property) => `${property} 180ms ease-out`)
  .join(", ");

/**
 * Props for an existing element that should appear at reveal step `at`. Spread them onto the
 * opening tag only, so the markup and layout stay the same. The fade and lift use CSS transitions,
 * which the "animations off" rule in presentation.css switches off. The lift is 3D: the element
 * comes forward out of depth and tilts level.
 */
export function revealProps(deck: DeckMotion, at: number) {
  const shown = isShown(deck, at);
  return {
    "data-reveal": at,
    inert: shown ? undefined : true,
    style: {
      opacity: shown ? 1 : 0,
      transform: shown
        ? "perspective(1200px) translate3d(0, 0, 0) rotateX(0deg)"
        : "perspective(1200px) translate3d(0, 22px, -70px) rotateX(14deg)",
      transition: `opacity ${REVEAL_SECONDS}s ${REVEAL_EASE_CSS}, transform ${REVEAL_SECONDS}s ${REVEAL_EASE_CSS}, ${HOVER_TRANSITIONS}`,
    },
  } as const;
}

/** Props for an SVG line or group that is drawn at reveal step `at` (see deck-entrance.ts). */
export function drawProps(deck: DeckMotion, at: number) {
  return {
    "data-reveal": at,
    "data-draw": "",
    style: { opacity: isShown(deck, at) ? 1 : 0, transition: "opacity 0.2s ease" },
  } as const;
}

/** Below this, an entrance looks finished already, so Next should move on and not be used up. */
const ENTRANCE_NEARLY_DONE_MS = 250;

/**
 * Jumps every running animation on the slide to its last frame. Returns true when the slide's
 * entrance still had a visible part left. Endless animations are left alone.
 */
export function finishDeckAnimations(root: HTMLElement | null, jobs: MotionJobs): boolean {
  let entrance = false;
  for (const animation of root?.getAnimations({ subtree: true }) ?? []) {
    const timing = animation.effect?.getComputedTiming();
    if (animation.playState !== "running" || !timing || timing.iterations === Infinity) continue;
    const name = "animationName" in animation ? String(animation.animationName) : animation.id;
    const left = Number(timing.endTime ?? 0) - Number(animation.currentTime ?? 0);
    if (name.startsWith("s2e") && left > ENTRANCE_NEARLY_DONE_MS) entrance = true;
    animation.finish();
  }
  for (const [finish, job] of [...jobs]) {
    if (job.entrance && job.endsAt - performance.now() > ENTRANCE_NEARLY_DONE_MS) entrance = true;
    finish();
  }
  return entrance;
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True when the operating system asks for reduced motion. */
export function useSystemReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}

const defaultFormat = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Counts from 0 up to `to` when its step is reached (at 0: as soon as the slide opens).
 * With animations off, after going back, and in print it shows the final value at once.
 */
export function CountUp({
  to,
  at = 0,
  delay = 0,
  format = defaultFormat,
  className,
}: {
  to: number;
  at?: number;
  /** Seconds to wait, so a count can start when its card has appeared. */
  delay?: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const deck = useDeckMotion();
  const shown = isShown(deck, at);
  // Start at the real value: print, server markup and motion-off all show it without waiting.
  const [value, setValue] = useState<number>(to);

  // Runs before paint, so the count starts from 0 without a flash of the final value.
  const { animationsOn, instant, jobs } = deck;
  useLayoutEffect(() => {
    if (!animationsOn || (shown && instant)) {
      setValue(to);
      return;
    }
    setValue(0);
    if (!shown) return;
    const finish = () => {
      controls.stop();
      jobs.delete(finish);
      setValue(to);
    };
    const controls = animate(0, to, {
      duration: COUNT_SECONDS,
      delay,
      ease: "easeOut",
      onUpdate: (latest) => setValue(latest),
      onComplete: finish,
    });
    jobs.set(finish, {
      entrance: at === 0,
      endsAt: performance.now() + (delay + COUNT_SECONDS) * 1000,
    });
    return () => {
      controls.stop();
      jobs.delete(finish);
    };
  }, [animationsOn, at, delay, instant, jobs, shown, to]);

  return (
    <span data-reveal={at} className={["s2e-deck-tabular", className].filter(Boolean).join(" ")}>
      {format(value)}
    </span>
  );
}

/** A figure that changes, such as a calculator's, counts this fast so it keeps up with the input. */
const CHANGE_SECONDS = 0.5;

/** Every number in a figure such as "40+", ">800K", "50%", "35,000 ETB" or "51 / 52". */
const FIGURE_NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

type FigurePart =
  | { kind: "text"; text: string }
  | { kind: "number"; value: number; decimals: number; grouped: boolean };

function splitFigure(text: string): FigurePart[] {
  const parts: FigurePart[] = [];
  let last = 0;
  for (const match of text.matchAll(FIGURE_NUMBER)) {
    const raw = match[0];
    const start = match.index ?? 0;
    if (start > last) parts.push({ kind: "text", text: text.slice(last, start) });
    const plain = raw.replace(/,/g, "");
    const dot = plain.indexOf(".");
    parts.push({
      kind: "number",
      value: Number(plain),
      decimals: dot === -1 ? 0 : plain.length - dot - 1,
      grouped: raw.includes(","),
    });
    last = start + raw.length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}

/** The figure's text with each number replaced by its value at this moment. */
function formatFigure(parts: FigurePart[], values: number[]): string {
  let next = 0;
  return parts
    .map((part) => {
      if (part.kind === "text") return part.text;
      const fixed = values[next++].toFixed(part.decimals);
      if (!part.grouped) return fixed;
      const [whole, fraction] = fixed.split(".");
      const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      return fraction === undefined ? grouped : `${grouped}.${fraction}`;
    })
    .join("");
}

/**
 * A figure as it reads at rest, such as "40+" or "51 / 52". Every number in it counts up from 0
 * when its step is reached (at 0: as soon as the slide opens). When the figure changes, as a
 * calculator's does, it counts from the old value to the new one. With animations off, after going
 * back, and in print it shows the final text at once.
 */
export function CountText({
  text,
  at = 0,
  delay = 0,
  className,
}: {
  text: string;
  at?: number;
  /** Seconds to wait, so a count can start when its card has appeared. */
  delay?: number;
  className?: string;
}) {
  const deck = useDeckMotion();
  const shown = isShown(deck, at);
  const { animationsOn, instant, jobs } = deck;
  const parts = useMemo(() => splitFigure(text), [text]);
  const targets = useMemo(
    () => parts.flatMap((part) => (part.kind === "number" ? [part.value] : [])),
    [parts],
  );
  // The numbers on screen now. Null before the first count, which starts from zero.
  const onScreen = useRef<number[] | null>(null);
  // The figure while it counts. Null shows the exact final text.
  const [frame, setFrame] = useState<string | null>(null);

  useLayoutEffect(() => {
    const showFinal = () => {
      onScreen.current = targets;
      setFrame(null);
    };
    if (!animationsOn || (shown && instant)) {
      showFinal();
      return;
    }
    // Before its step, a figure waits at zero, out of sight.
    if (!shown) {
      const zeros = targets.map(() => 0);
      onScreen.current = zeros;
      setFrame(formatFigure(parts, zeros));
      return;
    }
    const previous = onScreen.current;
    const from = previous?.length === targets.length ? previous : targets.map(() => 0);
    if (from.every((value, i) => value === targets[i])) {
      showFinal();
      return;
    }
    const fromZero = from.every((value) => value === 0);
    const duration = fromZero ? COUNT_SECONDS : CHANGE_SECONDS;
    const wait = fromZero ? delay : 0;
    const finish = () => {
      controls.stop();
      jobs.delete(finish);
      showFinal();
    };
    const controls = animate(0, 1, {
      duration,
      delay: wait,
      ease: "easeOut",
      onUpdate: (progress) => {
        const values = from.map((start, i) => start + (targets[i] - start) * progress);
        onScreen.current = values;
        setFrame(formatFigure(parts, values));
      },
      onComplete: finish,
    });
    jobs.set(finish, {
      entrance: at === 0 && fromZero,
      endsAt: performance.now() + (wait + duration) * 1000,
    });
    return () => {
      controls.stop();
      jobs.delete(finish);
    };
  }, [animationsOn, at, delay, instant, jobs, parts, shown, targets]);

  return (
    <span
      data-reveal={at}
      className={["s2e-deck-tabular", className].filter(Boolean).join(" ")}
      style={{ display: "inline-grid" }}
    >
      {/* The final text holds the width, so the figure does not shift as it counts. */}
      <span aria-hidden="true" style={{ gridArea: "1 / 1", visibility: "hidden" }}>
        {text}
      </span>
      <span style={{ gridArea: "1 / 1" }}>{frame ?? text}</span>
    </span>
  );
}

/**
 * For Recharts, which animates with its own script (see DeckChart). True while the chart that
 * appears at step `at` may grow. Next and the Animations button finish the growth at once, like
 * every other animation. Its `ms` start to count when the chart is `built`.
 */
export function useChartMotion(at: number, ms: number, built: boolean): boolean {
  const deck = useDeckMotion();
  const { animationsOn, instant, jobs } = deck;
  const shown = isShown(deck, at);
  const [done, setDone] = useState(false);
  const active = animationsOn && !instant && !done;

  useLayoutEffect(() => {
    if (!active || !shown) return;
    const finish = () => {
      jobs.delete(finish);
      setDone(true);
    };
    jobs.set(finish, { entrance: at === 0, endsAt: performance.now() + ms });
    const timer = built ? window.setTimeout(finish, ms + 150) : undefined;
    return () => {
      window.clearTimeout(timer);
      jobs.delete(finish);
    };
  }, [active, at, built, jobs, ms, shown]);

  return active;
}
