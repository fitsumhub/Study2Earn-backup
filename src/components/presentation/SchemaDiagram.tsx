import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { cn } from "@/lib/utils";
import {
  TOTAL_TABLES,
  type SchemaDiagramData,
  type SchemaLink,
  type SchemaTable,
} from "@/presentation/data/schemaDiagrams";
import { drawIn, riseIn } from "./deck-entrance";
import { useDeckLayout } from "./deck-layout";
import { ENTRANCE_ID, useDeckMotion } from "./deck-motion";

/* Measurements in px. They must match the .s2e-schema rules in presentation-layout.css. */
const WIDTH = 1184;
const GRID_COLS = 5;
const HEAD_H = 30;
const ROW_H = 22;
const BODY_PAD = 6;
const MORE_H = 18;
const CORNER = 7;

/** Each table comes in this long after the one before it, and its line follows. */
const TABLE_STEP_MS = 95;
const LINE_AFTER_TABLE_MS = 170;
const LINE_MS = 520;

type Box = { x: number; y: number; w: number; h: number };
type Point = [number, number];

function cardHeight(table: SchemaTable) {
  const more = table.columnCount > table.columns.length ? MORE_H : 0;
  return HEAD_H + BODY_PAD * 2 + table.columns.length * ROW_H + more;
}

function placeTables(data: SchemaDiagramData) {
  const pitch = (WIDTH - data.cardWidth) / (GRID_COLS - 1);
  const rowHeight = (row: number) =>
    Math.max(...data.tables.filter((t) => t.row === row).map(cardHeight));
  const top = rowHeight(0);
  const boxes = new Map<string, Box>();
  for (const t of data.tables) {
    boxes.set(t.name, {
      x: t.col * pitch,
      y: t.row === 0 ? 0 : top + data.rowGap,
      w: data.cardWidth,
      h: cardHeight(t),
    });
  }
  const { col, row, span } = data.note;
  return {
    boxes,
    note: {
      x: col * pitch,
      y: row === 0 ? 0 : top + data.rowGap,
      w: (span - 1) * pitch + data.cardWidth,
    },
    height: top + data.rowGap + rowHeight(1),
    busY: top + data.rowGap / 2,
  };
}

/** Joins points with straight lines and small rounded corners. */
function roundedPath(points: Point[]) {
  const [start, ...rest] = points;
  let d = `M ${start[0]} ${start[1]}`;
  rest.forEach(([x, y], i) => {
    const next = rest[i + 1];
    if (!next) {
      d += ` L ${x} ${y}`;
      return;
    }
    const [px, py] = points[i];
    const r = Math.min(
      CORNER,
      Math.hypot(x - px, y - py) / 2,
      Math.hypot(next[0] - x, next[1] - y) / 2,
    );
    const ax = x - Math.sign(x - px) * r;
    const ay = y - Math.sign(y - py) * r;
    const bx = x + Math.sign(next[0] - x) * r;
    const by = y + Math.sign(next[1] - y) * r;
    d += ` L ${ax} ${ay} Q ${x} ${y} ${bx} ${by}`;
  });
  return d;
}

type Connector = { line: string; parentEnd: string; childEnd: string; circle: Point | null };

/** The line of one foreign key, with crow's-foot ends: a bar for one, three toes for many. */
function connect(
  link: SchemaLink,
  tables: Map<string, SchemaTable>,
  place: ReturnType<typeof placeTables>,
): Connector | null {
  const parent = tables.get(link.from);
  const child = tables.get(link.to);
  const a = place.boxes.get(link.from);
  const b = place.boxes.get(link.to);
  if (!parent || !child || !a || !b) return null;

  const rowY = (box: Box, index: number) => box.y + HEAD_H + BODY_PAD + (index + 0.5) * ROW_H;
  let points: Point[];
  if (link.route === "side") {
    const y1 = rowY(a, 0);
    const y2 = rowY(
      b,
      child.columns.findIndex((c) => c.name === link.column),
    );
    const x1 = a.x + a.w;
    const turn = x1 + (b.x - x1) * (link.offset ?? 0.5);
    points =
      y1 === y2
        ? [
            [x1, y1],
            [b.x, y2],
          ]
        : [
            [x1, y1],
            [turn, y1],
            [turn, y2],
            [b.x, y2],
          ];
  } else if (link.route === "vertical") {
    const x = a.x + a.w / 2;
    const down = a.y < b.y;
    points = [
      [x, down ? a.y + a.h : a.y],
      [x, down ? b.y : b.y + b.h],
    ];
  } else {
    const x = b.x + b.w / 2 + (link.offset ?? 0);
    const end: Point = [x, child.row === 0 ? b.y + b.h : b.y];
    const startX = a.x + a.w / 2;
    points =
      Math.abs(startX - x) < 1
        ? [[x, a.y + a.h], end]
        : [[startX, a.y + a.h], [startX, place.busY], [x, place.busY], end];
  }

  const unit = ([x1, y1]: Point, [x2, y2]: Point): Point => {
    const length = Math.hypot(x2 - x1, y2 - y1) || 1;
    return [(x2 - x1) / length, (y2 - y1) / length];
  };
  const bar = ([x, y]: Point, [ux, uy]: Point, at: number) => {
    const cx = x + ux * at;
    const cy = y + uy * at;
    return `M ${cx - uy * 5.5} ${cy - ux * 5.5} L ${cx + uy * 5.5} ${cy + ux * 5.5}`;
  };

  const first = points[0];
  const last = points[points.length - 1];
  const out = unit(first, points[1]);
  const back = unit(last, points[points.length - 2]);
  const apex: Point = [last[0] + back[0] * 11, last[1] + back[1] * 11];
  const toes = [-6, 0, 6]
    .map((n) => `M ${apex[0]} ${apex[1]} L ${last[0] - back[1] * n} ${last[1] + back[0] * n}`)
    .join(" ");

  return {
    line: roundedPath(points),
    parentEnd: bar(first, out, 7),
    childEnd: link.single ? bar(last, back, 7) : toes,
    circle: link.optional ? [first[0] + out[0] * 14, first[1] + out[1] * 14] : null,
  };
}

/**
 * A database schema drawn as an entity-relationship diagram. The tables come in from parent to
 * child and each foreign key is drawn when its table is there. Pointing at a table brings out its
 * own links. On phones and portrait tablets the cards become a list, and each foreign key names the
 * table it points to.
 */
export function SchemaDiagram({ data }: { data: SchemaDiagramData }) {
  const { animationsOn, instant } = useDeckMotion();
  const { mode, canvasW } = useDeckLayout();
  const rootRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);

  const place = useMemo(() => placeTables(data), [data]);
  const connectors = useMemo(() => {
    const tables = new Map(data.tables.map((t) => [t.name, t]));
    return data.links.map((link) => ({ link, shape: connect(link, tables, place) }));
  }, [data, place]);

  // Plays once, when the diagram opens. Going back shows it finished.
  const [playOnOpen] = useState(animationsOn && !instant);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !playOnOpen) return;
    const cards = [...root.querySelectorAll<HTMLElement>("[data-table]")];
    const order = new Map(cards.map((card, i) => [card.dataset.table ?? "", i]));
    const note = root.querySelector(".s2e-schema-note");
    const pieces = note ? [...cards, note] : cards;
    riseIn(
      pieces.map((el, i) => ({ el, delay: i * TABLE_STEP_MS })),
      ENTRANCE_ID,
      16,
    );
    const lines: { el: Element; delay: number }[] = [];
    root.querySelectorAll<SVGGElement>("[data-child]").forEach((group) => {
      const ends = Math.max(
        order.get(group.dataset.child ?? "") ?? 0,
        order.get(group.dataset.parent ?? "") ?? 0,
      );
      const start = ends * TABLE_STEP_MS + LINE_AFTER_TABLE_MS;
      const line = group.querySelector(".s2e-schema-line");
      if (line) lines.push({ el: line, delay: start });
      group.querySelectorAll(".s2e-schema-end").forEach((end) => {
        const late = end.classList.contains("s2e-schema-end-child") ? LINE_MS * 0.8 : 0;
        end.animate([{ opacity: 0, offset: 0 }], {
          duration: 200,
          delay: start + late,
          fill: "backwards",
          id: ENTRANCE_ID,
        });
      });
    });
    drawIn(lines, ENTRANCE_ID, LINE_MS);
  }, [playOnOpen]);

  const related = useMemo(() => {
    if (!active) return null;
    const names = new Set([active]);
    for (const l of data.links) {
      if (l.from === active) names.add(l.to);
      if (l.to === active) names.add(l.from);
    }
    return names;
  }, [active, data.links]);

  // The canvas is narrower on a landscape tablet. The whole diagram shrinks a little with it.
  const scale = mode === "stage" ? Math.min(1, (canvasW - (canvasW < 1279 ? 68 : 96)) / WIDTH) : 1;

  return (
    <div
      className="s2e-schema"
      style={{ "--schema-h": `${place.height}px`, "--schema-scale": scale } as CSSProperties}
    >
      <div ref={rootRef} className="s2e-schema-plan" onPointerLeave={() => setActive(null)}>
        <svg
          className="s2e-schema-lines"
          viewBox={`0 0 ${WIDTH} ${place.height}`}
          width={WIDTH}
          height={place.height}
          aria-hidden="true"
        >
          {connectors.map(({ link, shape }) => {
            if (!shape) return null;
            const on = active !== null && (link.from === active || link.to === active);
            return (
              <g
                key={`${link.to}.${link.column}`}
                data-parent={link.from}
                data-child={link.to}
                className={cn(on && "s2e-schema-on", active !== null && !on && "s2e-schema-dim")}
              >
                <path className="s2e-schema-line" d={shape.line} />
                <path className="s2e-schema-end" d={shape.parentEnd} />
                {shape.circle && (
                  <circle
                    className="s2e-schema-end s2e-schema-circle"
                    cx={shape.circle[0]}
                    cy={shape.circle[1]}
                    r={3.6}
                  />
                )}
                <path className="s2e-schema-end s2e-schema-end-child" d={shape.childEnd} />
              </g>
            );
          })}
        </svg>

        {data.tables.map((table) => {
          const box = place.boxes.get(table.name);
          if (!box) return null;
          const more = table.columnCount - table.columns.length;
          return (
            <div
              key={table.name}
              data-table={table.name}
              data-domain={table.domain}
              onPointerEnter={(e) => e.pointerType === "mouse" && setActive(table.name)}
              className={cn(
                "s2e-schema-card border border-[#ECDCD8] bg-white",
                active === table.name && "s2e-schema-on",
                related && !related.has(table.name) && "s2e-schema-dim",
              )}
              style={
                {
                  "--x": `${box.x}px`,
                  "--y": `${box.y}px`,
                  "--w": `${box.w}px`,
                  "--h": `${box.h}px`,
                } as CSSProperties
              }
            >
              <div className="s2e-schema-head">{table.name}</div>
              <ul className="s2e-schema-body">
                {table.columns.map((c) => (
                  <li key={c.name} className="s2e-schema-row">
                    <span className="s2e-schema-keys">
                      {c.pk && <b data-key="pk">PK</b>}
                      {c.fk && <b data-key="fk">FK</b>}
                      {c.unique && !c.pk && !c.fk && <b data-key="uq">UQ</b>}
                    </span>
                    <span className="s2e-schema-name text-[#261715]">{c.name}</span>
                    <span
                      className={cn("s2e-schema-type text-[#544542]", c.fk && "s2e-schema-type-fk")}
                    >
                      {c.type}
                    </span>
                    {c.fk && <span className="s2e-schema-ref text-[#0F6973]">→ {c.fk}</span>}
                  </li>
                ))}
              </ul>
              {more > 0 && (
                <div className="s2e-schema-more text-[#544542]">
                  + {more} more {more === 1 ? "column" : "columns"}
                </div>
              )}
            </div>
          );
        })}

        <div
          className="s2e-schema-note"
          style={
            {
              "--x": `${place.note.x}px`,
              "--y": `${place.note.y}px`,
              "--w": `${place.note.w}px`,
            } as CSSProperties
          }
        >
          <div className="font-serif text-[21px] font-bold leading-tight text-[#261715]">
            {data.note.title}
          </div>
          <p className="mt-1.5 text-[14.5px] leading-snug text-[#544542]">{data.note.text}</p>
        </div>
      </div>

      <div className="s2e-schema-legend text-[#544542]">
        <span>
          <strong className="text-[#261715]">
            {data.tables.length} of {TOTAL_TABLES} tables
          </strong>{" "}
          with their main columns
        </span>
        <span className="s2e-stage-only s2e-schema-symbols">
          <span>
            <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true">
              <path d="M 0 6 H 26 M 8 0.5 V 11.5" />
            </svg>
            one
          </span>
          <span>
            <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true">
              <path d="M 0 6 H 26 M 14 6 L 26 0 M 14 6 L 26 12" />
            </svg>
            many
          </span>
          <span>
            <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true">
              <path d="M 0 6 H 9 M 17 6 H 26" />
              <circle cx="13" cy="6" r="3.8" />
            </svg>
            optional
          </span>
        </span>
      </div>
    </div>
  );
}
