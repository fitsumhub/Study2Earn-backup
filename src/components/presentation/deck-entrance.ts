import { ENTRANCE_ID, REVEAL_EASE_CSS } from "./deck-motion";

/*
 * Brings a slide's content in, in reading order: label, title, text, cards, visual. Slides need no
 * extra markup for it. Layout wrappers are looked through, and every text, card or picture inside
 * them fades up one after the other. Lines marked `data-draw` are drawn from start to end.
 *
 * It uses the Web Animations API, so the elements themselves never change and Next can finish a
 * running animation at any moment (finishDeckAnimations in deck-motion.tsx).
 *
 * Optional hooks: data-enter="block" keeps an element in one piece, and data-enter="group" looks
 * inside an element that has its own border or background.
 */

const RISE_MS = 520;
const DRAW_MS = 640;
const STAGGER_MS = 70;
/**
 * A slide comes in over at most this many steps. On denser slides the label, badge, title and text
 * still follow each other, and after that neighbours share a step, so the last is never far behind.
 */
const MAX_STEPS = 13;
const HEADER_STEPS = 4;
/** The slide itself is arriving during this time. */
const ENTRANCE_DELAY_MS = 120;
/** A panel larger than this part of the slide comes in first, followed by its rows. */
const PANEL_AREA = 0.18;

const REVEAL_ID = "reveal";
const ONE_PIECE =
  "p, h1, h2, h3, h4, ul, ol, a, button, span, img, svg, table, [data-enter='block']";

type Timed = { el: Element; delay: number };

/*
 * Both functions read everything they need before they start the first animation. Mixed, every read
 * would make the browser work out the styles of the whole slide again.
 */

/** Fades elements up into place, each after its own delay. */
export function riseIn(items: Timed[], id = ENTRANCE_ID, distance = 20) {
  // `translate` leaves an element's own transform alone, unless it is in use already.
  const starts: Keyframe[] = items.map(({ el }) =>
    getComputedStyle(el).translate === "none"
      ? { translate: `0 ${distance}px` }
      : { transform: `translateY(${distance}px)` },
  );
  items.forEach(({ el, delay }, i) => {
    el.animate([{ opacity: 0, ...starts[i], offset: 0 }], {
      duration: RISE_MS,
      delay,
      easing: REVEAL_EASE_CSS,
      fill: "backwards",
      id,
    });
  });
}

/** Draws lines from their start. Dashed lines and strips are uncovered from the left instead. */
export function drawIn(items: Timed[], id = ENTRANCE_ID, duration = DRAW_MS) {
  const lengths = items.map(({ el }) =>
    el instanceof SVGGeometryElement && el.dataset.draw !== "wipe" ? el.getTotalLength() : null,
  );
  items.forEach(({ el, delay }, i) => {
    const length = lengths[i];
    const dash = { strokeDasharray: `${length} ${length}` };
    const frames: Keyframe[] =
      length === null
        ? [{ clipPath: "inset(-4px 100% -4px -4px)" }, { clipPath: "inset(-4px)" }]
        : [
            { ...dash, strokeDashoffset: length + 2, opacity: 0 },
            { opacity: 1, offset: 0.3 },
            { ...dash, strokeDashoffset: 0 },
          ];
    el.animate(frames, {
      duration,
      delay,
      easing: "cubic-bezier(0.6, 0, 0.2, 1)",
      fill: "backwards",
      id,
    });
  });
}

function hasOwnText(el: Element) {
  return [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
}

function isPainted(style: CSSStyleDeclaration) {
  return (
    style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
    style.backgroundImage !== "none" ||
    [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth]
      .map(parseFloat)
      .some((width) => width > 0)
  );
}

/** True for content that is still waiting for its click. */
function isPending(el: Element, step: number) {
  const reveal = el.closest<HTMLElement>("[data-reveal]:not([data-reveal='0'])");
  return reveal !== null && Number(reveal.dataset.reveal) > step;
}

/** Collects the pieces inside `parent` in reading order. */
function collectBlocks(parent: Element, slideArea: number, step: number, out: Element[]) {
  for (const el of parent.children) {
    if (el.getAttribute("aria-hidden") === "true" || isPending(el, step)) continue;
    const style = getComputedStyle(el);
    if (style.display === "none") continue;
    const box = el.getBoundingClientRect();
    // On a phone, content further down the page is simply there when the reader reaches it.
    if (box.top > window.innerHeight) continue;

    const group = el.getAttribute("data-enter") === "group";
    const onePiece =
      !group && (el.childElementCount === 0 || el.matches(ONE_PIECE) || hasOwnText(el));
    if (onePiece) {
      out.push(el);
      continue;
    }
    if (!group && isPainted(style)) {
      out.push(el);
      if (box.width * box.height < slideArea * PANEL_AREA) continue;
    }
    collectBlocks(el, slideArea, step, out);
  }
}

function playBlocks(blocks: Element[], delay: number, id: string) {
  const dense = (MAX_STEPS - HEADER_STEPS) / (blocks.length - HEADER_STEPS);
  const items = blocks.map((el, i) => {
    const shared = blocks.length > MAX_STEPS && i > HEADER_STEPS;
    const at = shared ? HEADER_STEPS + Math.floor((i - HEADER_STEPS) * dense) : i;
    return { el, delay: delay + at * STAGGER_MS };
  });
  riseIn(items, id);
  return Math.min(blocks.length, MAX_STEPS) * STAGGER_MS;
}

function areaOf(el: Element) {
  const box = el.getBoundingClientRect();
  return box.width * box.height;
}

/** Plays when a slide opens. `step` is the last reveal step that is already visible. */
export function playEntrance(slide: HTMLElement | null, step: number) {
  if (!slide) return;
  const blocks: Element[] = [];
  collectBlocks(slide, areaOf(slide), step, blocks);
  const taken = playBlocks(blocks, ENTRANCE_DELAY_MS, ENTRANCE_ID);
  const lines = [...slide.querySelectorAll("[data-draw]")].filter((el) => !isPending(el, step));
  drawIn(lines.map((el, i) => ({ el, delay: ENTRANCE_DELAY_MS + taken * 0.5 + i * 60 })));
}

/** Plays when a click shows step `step`: its cards follow each other and its lines are drawn. */
export function playReveal(slide: HTMLElement | null, step: number) {
  if (!slide) return;
  const slideArea = areaOf(slide);
  const blocks: Element[] = [];
  const lines: Element[] = [];
  for (const el of slide.querySelectorAll(`[data-reveal="${step}"]`)) {
    if (el.matches("span")) continue;
    lines.push(...(el.matches("[data-draw]") ? [el] : el.querySelectorAll("[data-draw]")));
    if (el instanceof SVGElement) continue;
    const painted = isPainted(getComputedStyle(el));
    if (painted) blocks.push(el);
    if (!painted || areaOf(el) >= slideArea * PANEL_AREA) {
      collectBlocks(el, slideArea, step, blocks);
    }
  }
  const taken = playBlocks(blocks, 0, REVEAL_ID);
  const start = Math.min(taken, 420);
  drawIn(
    lines.map((el, i) => ({ el, delay: start + i * 60 })),
    REVEAL_ID,
  );
}
