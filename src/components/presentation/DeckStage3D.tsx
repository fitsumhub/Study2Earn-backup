import type { CSSProperties } from "react";

import { useDeckMotion } from "./deck-motion";

/*
 * The 3D backdrop behind every slide: a receding floor, a slow sheen, and the shapes that suit the
 * slide's subject. It is plain CSS 3D, not WebGL, so it costs the same on every device and a
 * headless browser can check it. It sits under the slide body (z-0 against the body's z-10), takes
 * no pointer input, and keeps its shapes in the side gutters at low contrast.
 *
 * Positions come from a hash of the slug, never Math.random, so the server and the browser agree.
 * With animations off, or in the overview thumbnails (no reveal context), the stage stays still.
 */

type Motif = "floor" | "cubes" | "slabs" | "columns" | "sheets" | "rings" | "coins" | "nodes";

type Shape = {
  kind: "box" | "ring" | "coin" | "node";
  /** Boxes only: how the box moves. */
  pose?: "spin" | "sway" | "grow";
  /** Side lengths as fractions of the shape's size. Round shapes use w as their diameter. */
  w: number;
  h: number;
  dp: number;
  /** Size range, in container widths (cqw). */
  size: [number, number];
  /** Tilt range in degrees, about the X axis. */
  tilt: [number, number];
  /** Seconds for one cycle of the shape's own motion. */
  cycle: [number, number];
  count: number;
};

const SHAPES: Record<Exclude<Motif, "floor">, Shape> = {
  cubes: {
    kind: "box",
    pose: "spin",
    w: 1,
    h: 1,
    dp: 1,
    size: [3.2, 5.2],
    tilt: [-30, -12],
    cycle: [14, 22],
    count: 8,
  },
  slabs: {
    kind: "box",
    pose: "sway",
    w: 1.2,
    h: 0.9,
    dp: 0.05,
    size: [3, 4.4],
    tilt: [58, 70],
    cycle: [9, 14],
    count: 6,
  },
  columns: {
    kind: "box",
    pose: "grow",
    w: 0.42,
    h: 1.7,
    dp: 0.42,
    size: [2.6, 4.2],
    tilt: [-16, -6],
    cycle: [4, 7],
    count: 10,
  },
  sheets: {
    kind: "box",
    pose: "sway",
    w: 0.95,
    h: 1.25,
    dp: 0.02,
    size: [3.4, 5.4],
    tilt: [-14, 8],
    cycle: [8, 12],
    count: 8,
  },
  rings: {
    kind: "ring",
    w: 1.7,
    h: 1.7,
    dp: 0,
    size: [2.4, 3.8],
    tilt: [58, 74],
    cycle: [16, 24],
    count: 5,
  },
  coins: {
    kind: "coin",
    w: 1.05,
    h: 1.05,
    dp: 0,
    size: [2.4, 3.8],
    tilt: [-16, -4],
    cycle: [10, 16],
    count: 8,
  },
  nodes: {
    kind: "node",
    w: 0.55,
    h: 0.55,
    dp: 0,
    size: [3, 6],
    tilt: [0, 0],
    cycle: [3, 5],
    count: 12,
  },
};

/** The motif for each slide, by slug. A slide that is not listed gets the floor alone. */
const MOTIF_BY_SLUG: Record<string, Motif> = {
  cover: "floor",
  vision: "rings",
  problem: "cubes",
  objectives: "nodes",
  feasibility: "coins",
  scope: "slabs",
  "related-systems": "nodes",
  methodology: "columns",
  requirements: "sheets",
  "ooad-domain": "slabs",
  "use-case": "nodes",
  solution: "cubes",
  "platform-overview": "floor",
  "student-experience": "slabs",
  "ai-study": "nodes",
  "learning-materials": "sheets",
  "examination-preparation": "columns",
  "question-bank": "sheets",
  gamification: "coins",
  "rewards-calculator": "coins",
  "rewards-payouts": "coins",
  "admin-dashboard": "cubes",
  "system-architecture": "floor",
  "technology-stack": "cubes",
  "ai-architecture": "nodes",
  "database-infrastructure": "columns",
  "security-reliability": "rings",
  "testing-evaluation": "columns",
  "challenges-future": "rings",
  closing: "floor",
};

type Placed = {
  x: number;
  y: number;
  z: number;
  size: number;
  float: number;
  delay: number;
  tilt: number;
  turn: number;
  cycle: number;
};

/** A stable pseudo-random value in [0, 1) for a seed and a slot. */
function unit(seed: number, slot: number) {
  const v = Math.sin(seed * 12.9898 + slot * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Fixed positions for one slide: even shapes sit in the left gutter, odd ones in the right. */
function placeAll(slug: string, shape: Shape): Placed[] {
  let seed = 17;
  for (const ch of slug) seed = (seed * 31 + ch.charCodeAt(0)) % 100003;
  const span = (lo: number, hi: number, u: number) => lo + (hi - lo) * u;
  return Array.from({ length: shape.count }, (_, i) => {
    const r = (slot: number) => unit(seed + i * 7.31, slot);
    return {
      x: i % 2 === 0 ? span(0, 4, r(1)) : span(96, 99.5, r(2)),
      y: span(20, 90, r(3)),
      z: Math.round(span(-80, 80, r(4))),
      size: span(shape.size[0], shape.size[1], r(5)),
      float: span(6, 12, r(6)),
      delay: -span(0, 9, r(7)),
      tilt: span(shape.tilt[0], shape.tilt[1], r(8)),
      turn: Math.round(span(-150, 150, r(9))),
      cycle: span(shape.cycle[0], shape.cycle[1], r(10)),
    };
  });
}

/** The custom properties one shape needs. The CSS in presentation-layout.css reads them. */
function shapeVars(shape: Shape, p: Placed): CSSProperties {
  return {
    "--dk-x": `${p.x.toFixed(2)}%`,
    "--dk-y": `${p.y.toFixed(2)}%`,
    "--dk-z": `${p.z}px`,
    "--dk-w": `${(p.size * shape.w).toFixed(2)}cqw`,
    "--dk-h": `${(p.size * shape.h).toFixed(2)}cqw`,
    "--dk-dp": `${(p.size * shape.dp).toFixed(2)}cqw`,
    "--dk-tilt": `${p.tilt.toFixed(1)}deg`,
    "--dk-turn": `${p.turn}deg`,
    "--dk-float": `${p.float.toFixed(2)}s`,
    "--dk-delay": `${p.delay.toFixed(2)}s`,
    "--dk-cycle": `${p.cycle.toFixed(2)}s`,
  } as CSSProperties;
}

const FACES = [0, 1, 2, 3, 4, 5];

/** The slide's backdrop. Place it first inside the slide shell, so the body and footer paint above it. */
export function DeckStage3D({ slug }: { slug: string }) {
  const deck = useDeckMotion();
  const motif = MOTIF_BY_SLUG[slug] ?? "floor";
  const shape = motif === "floor" ? null : SHAPES[motif];
  return (
    <div
      className="s2e-dk-stage"
      data-motif={motif}
      data-live={deck.animationsOn ? "on" : "off"}
      aria-hidden="true"
    >
      <div className="s2e-dk-sheen" />
      <div className="s2e-dk-floor" />
      {shape && (
        <div className="s2e-dk-world">
          {placeAll(slug, shape).map((p, i) => (
            <span key={i} className="s2e-dk-anchor" style={shapeVars(shape, p)}>
              {shape.kind === "box" ? (
                <span className="s2e-dk-box" data-pose={shape.pose}>
                  {FACES.map((face) => (
                    <i key={face} />
                  ))}
                </span>
              ) : (
                <span className={`s2e-dk-${shape.kind}`} />
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
