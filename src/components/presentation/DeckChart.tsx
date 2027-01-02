import { startTransition, useEffect, useState, type CSSProperties, type ReactElement } from "react";
import { ResponsiveContainer } from "recharts";

import { useChartMotion, useDeckMotion } from "./deck-motion";

/**
 * A Recharts chart that appears at reveal step `at` and grows for `ms`. Building a chart takes the
 * library a while, so on a moving deck the slide sets off first and the chart follows right behind
 * it. With animations off the chart is there at once.
 */
export function DeckChart({
  at,
  ms,
  children,
}: {
  at: number;
  ms: number;
  /** Gets whether the chart may grow, for `isAnimationActive`. */
  children: (grows: boolean) => ReactElement;
}) {
  const { animationsOn } = useDeckMotion();
  const [built, setBuilt] = useState(!animationsOn);
  const grows = useChartMotion(at, ms, built);

  useEffect(() => {
    if (built) return;
    // By the second frame, the first picture of the new slide is on screen.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => startTransition(() => setBuilt(true)));
    });
    return () => cancelAnimationFrame(frame);
  }, [built]);

  return (
    <div className="s2e-chart size-full">
      {(built || !animationsOn) && (
        <ResponsiveContainer width="100%" height="100%">
          {children(grows)}
        </ResponsiveContainer>
      )}
    </div>
  );
}

/*
 * The library's own labels measure every word in the page, in the website's font, to find out where
 * to break lines. That takes most of the time a chart needs, and the result could change from one
 * day to the next with the website's theme. The deck's labels all fit on one line, so the two
 * components below simply write them.
 */

const DY = { start: "0.71em", middle: "0.355em", end: "0em" };

/** An axis label. Pass it as the `tick` of an axis, with its text style. */
export function AxisLabel({
  x = 0,
  y = 0,
  angle,
  verticalAnchor = "end",
  payload,
  textAnchor,
  fill,
  fontSize,
  fontWeight,
}: {
  x?: number;
  y?: number;
  angle?: number;
  verticalAnchor?: keyof typeof DY;
  payload?: { value: string | number };
  textAnchor?: "start" | "middle" | "end";
  fill: string;
  fontSize: number;
  fontWeight?: number;
}) {
  return (
    <text
      className="recharts-text recharts-cartesian-axis-tick-value"
      x={x}
      y={y}
      transform={angle ? `rotate(${angle}, ${x}, ${y})` : undefined}
      textAnchor={textAnchor}
      fill={fill}
      fontSize={fontSize}
      fontWeight={fontWeight}
    >
      <tspan x={x} dy={DY[verticalAnchor]}>
        {payload?.value}
      </tspan>
    </text>
  );
}

const VALUE_GAP = 5;

/** A bar's value above or beside it. Pass it as the `content` of a LabelList. */
export function BarValue({
  side,
  unit = "",
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  value,
  style,
}: {
  side: "top" | "right";
  unit?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  value?: number;
  style?: CSSProperties;
}) {
  const above = side === "top";
  return (
    <text
      x={above ? x + width / 2 : x + width + VALUE_GAP}
      y={above ? y - VALUE_GAP : y + height / 2}
      dy={above ? undefined : DY.middle}
      textAnchor={above ? "middle" : "start"}
      style={style}
    >
      {value}
      {unit}
    </text>
  );
}
