import { useLayoutEffect, type RefObject } from "react";

/*
 * Lines that join the boxes of a diagram. The ends are measured from the boxes, so a line stays
 * attached when the text, the font or the layout changes.
 *
 * Boxes carry data-node="name". Lines are <path data-from="name" data-to="name"> in an <svg>
 * without a viewBox that covers the diagram, so one unit is one pixel of the slide.
 */

type Box = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** The centre. */
  x: number;
  y: number;
};

/** Offsets are layout sizes: the stage's scale and a slide that is still moving in do not count. */
function boxOf(el: HTMLElement, root: HTMLElement): Box {
  let left = 0;
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    const parent = node.offsetParent as HTMLElement | null;
    left += node.offsetLeft;
    top += node.offsetTop;
    if (parent && parent !== root) {
      left += parent.clientLeft;
      top += parent.clientTop;
    }
    node = parent;
  }
  const { offsetWidth: width, offsetHeight: height } = el;
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    x: left + width / 2,
    y: top + height / 2,
  };
}

/** A straight line between the sides that face each other. */
export function straightLink(a: Box, b: Box): string {
  const rightward = a.x < b.x;
  return `M ${rightward ? a.right : a.left} ${a.y} L ${rightward ? b.left : b.right} ${b.y}`;
}

const GUTTER = 10;
const CORNER = 9;

/** Leaves a card at its side, runs along the gutter and enters the hub level with its centre. */
export function hubLink(card: Box, hub: Box): string {
  const below = card.left < hub.x && card.right > hub.x;
  if (below) return `M ${hub.x} ${card.top} V ${hub.bottom}`;
  const side = card.x < hub.x ? 1 : -1;
  const start = side > 0 ? card.right : card.left;
  const end = side > 0 ? hub.left : hub.right;
  const gutter = start + side * GUTTER;
  const turn = Math.sign(hub.y - card.y);
  const r = Math.min(CORNER, Math.abs(hub.y - card.y) / 2);
  return [
    `M ${start} ${card.y} H ${gutter - side * r}`,
    `Q ${gutter} ${card.y} ${gutter} ${card.y + turn * r}`,
    `V ${hub.y - turn * r}`,
    `Q ${gutter} ${hub.y} ${gutter + side * r} ${hub.y}`,
    `H ${end}`,
  ].join(" ");
}

/** Places every line inside `rootRef` before paint, and again whenever the diagram changes size. */
export function useLinkLines(
  rootRef: RefObject<HTMLElement | null>,
  shape: (from: Box, to: Box) => string,
) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const place = () => {
      const nodes = new Map<string, HTMLElement>();
      for (const el of root.querySelectorAll<HTMLElement>("[data-node]")) {
        nodes.set(el.dataset.node ?? "", el);
      }
      for (const line of root.querySelectorAll<SVGPathElement>("path[data-from]")) {
        const from = nodes.get(line.dataset.from ?? "");
        const to = nodes.get(line.dataset.to ?? "");
        if (from && to) line.setAttribute("d", shape(boxOf(from, root), boxOf(to, root)));
      }
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(root);
    for (const el of root.querySelectorAll("[data-node]")) observer.observe(el);
    return () => observer.disconnect();
  }, [rootRef, shape]);
}
