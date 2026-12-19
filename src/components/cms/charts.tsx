/**
 * Studio charts, built to the data-viz method: validated categorical slots (light/dark selected,
 * not flipped), 2px lines, hairline recessive grid, direct end labels, a legend for 2+ series,
 * a crosshair tooltip (pointer + keyboard) and a table view for every chart.
 *
 * Palette (validated with the skill's validator on #ffffff and on the studio's dark panel
 * #0c1221): slot 1 blue, slot 2 orange, slot 3 aqua. Light orange/aqua sit below 3:1 on white,
 * so every chart ships visible labels and a table view (the relief rule).
 */
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { cn } from "@/lib/utils";
import { AppLink } from "@/components/platform/ui";

/** Chart tokens as CSS variables, light + dark (the site toggles dark with a `.dark` class). */
export const VIZ_ROOT =
  "[--viz-surface:#ffffff] [--viz-ink:#191919] [--viz-ink-2:#666666] [--viz-grid:#e7e7e7] [--viz-axis:#c2c2c2] [--viz-s1:#257de0] [--viz-s2:#f47230] [--viz-s3:#00b894] [--viz-up:#006c10] [--viz-down:#b42318] " +
  "dark:[--viz-surface:#0c1221] dark:[--viz-ink:#efefef] dark:[--viz-ink-2:#9c9c9c] dark:[--viz-grid:#232b3b] dark:[--viz-axis:#3a4456] dark:[--viz-s1:#338ced] dark:[--viz-s2:#e76624] dark:[--viz-s3:#00a888] dark:[--viz-up:#53c556] dark:[--viz-down:#f97066]";

const SERIES = ["var(--viz-s1)", "var(--viz-s2)", "var(--viz-s3)"] as const;

const full = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export const fmtNum = (n: number) => (Math.abs(n) >= 10_000 ? compact.format(n) : full.format(n));

function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

const shortDate = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const longDate = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

// ── Stat tile ───────────────────────────────────────────────────────────────

export function StatTile({ label, value, prev, periodLabel, href }: { label: string; value: number; prev?: number; periodLabel?: string; href?: string }) {
  let delta: null | { pct: number | null; dir: "up" | "down" | "flat" } = null;
  if (prev !== undefined) {
    const dir = value > prev ? "up" : value < prev ? "down" : "flat";
    delta = { dir, pct: prev > 0 ? Math.round(((value - prev) / prev) * 100) : null };
  }
  const body = (
    <>
      <p className="text-sm font-medium text-[var(--viz-ink-2)]">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-[var(--viz-ink)]">{fmtNum(value)}</p>
      {delta && (
        <p
          className={cn(
            "mt-1 inline-flex items-center gap-1 text-xs font-semibold",
            delta.dir === "up" ? "text-[var(--viz-up)]" : delta.dir === "down" ? "text-[var(--viz-down)]" : "text-[var(--viz-ink-2)]",
          )}
        >
          {delta.dir === "up" ? <ArrowUpRight className="size-3.5" aria-hidden="true" /> : delta.dir === "down" ? <ArrowDownRight className="size-3.5" aria-hidden="true" /> : <Minus className="size-3.5" aria-hidden="true" />}
          {delta.dir === "flat"
            ? "No change"
            : delta.pct === null
              ? `${delta.dir === "up" ? "Up" : "Down"} from ${fmtNum(prev!)}`
              : `${delta.pct > 0 ? "+" : ""}${delta.pct}%`}
          <span className="font-normal text-[var(--viz-ink-2)]">{periodLabel ? `vs ${periodLabel}` : ""}</span>
        </p>
      )}
    </>
  );
  const cls = cn("block rounded-2xl border border-slate-200 bg-[var(--viz-surface)] p-4 shadow-sm dark:border-slate-800", VIZ_ROOT, href && "transition hover:border-sky-300 dark:hover:border-sky-700");
  return href ? (
    <AppLink href={href} className={cls}>
      {body}
    </AppLink>
  ) : (
    <div className={cls}>{body}</div>
  );
}

// ── Line chart (trend over time) ────────────────────────────────────────────

type Series = { key: string; label: string; values: number[] };

export function TrendChart({ days, series, height = 260, ariaLabel }: { days: string[]; series: Series[]; height?: number; ariaLabel: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const m = { top: 12, right: 92, bottom: 28, left: 44 };
  const w = Math.max(1, width - m.left - m.right);
  const h = Math.max(1, height - m.top - m.bottom);
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const n = days.length;
  const x = (i: number) => (n <= 1 ? w / 2 : (i / (n - 1)) * w);
  const y = (v: number) => h - (v / top) * h;

  const paths = useMemo(
    () => series.map((s) => s.values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, w, h, top, n],
  );

  const xTickEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 70))));
  const last = n - 1;
  const ends = series.map((s, i) => ({ i, y: y(s.values[last] ?? 0), s }));
  const labelsFit = ends.every((a, i) => ends.every((b, j) => i === j || Math.abs(a.y - b.y) >= 16));

  const pick = (clientX: number) => {
    const rect = wrap.current?.getBoundingClientRect();
    if (!rect || n === 0) return;
    const px = clientX - rect.left - m.left;
    setActive(Math.min(last, Math.max(0, Math.round((px / w) * (n - 1)))));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") setActive((a) => Math.min(last, (a ?? last) + (a === null ? 0 : 1)));
    else if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? last) - (a === null ? 0 : 1)));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  const tipLeft = active === null ? 0 : m.left + x(active);
  return (
    <div className={VIZ_ROOT}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap items-center gap-4 text-xs text-[var(--viz-ink-2)]" aria-label="Legend">
          {series.map((s, i) => (
            <li key={s.key} className="inline-flex items-center gap-1.5">
              <svg width="16" height="4" aria-hidden="true">
                <line x1="1" y1="2" x2="15" y2="2" stroke={SERIES[i]} strokeWidth="2" strokeLinecap="round" />
              </svg>
              {s.label}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setTable((t) => !t)} className="rounded-lg px-2 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/50" aria-pressed={table}>
          {table ? "Show chart" : "Show as table"}
        </button>
      </div>

      {table ? (
        <div className="max-h-80 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-sm">
            <caption className="sr-only">{ariaLabel}</caption>
            <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900">
              <tr>
                <th className="px-3 py-2 font-semibold">Day</th>
                {series.map((s) => (
                  <th key={s.key} className="px-3 py-2 text-right font-semibold">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {days.map((d, i) => (
                <tr key={d} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-3 py-1.5">{longDate(d)}</td>
                  {series.map((s) => (
                    <td key={s.key} className="px-3 py-1.5 text-right">
                      {full.format(s.values[i] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={wrap} className="relative select-none" style={{ height }}>
          <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block overflow-visible">
            <g transform={`translate(${m.left},${m.top})`}>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={0} x2={w} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--viz-axis)" : "var(--viz-grid)"} strokeWidth={1} shapeRendering="crispEdges" />
                  <text x={-8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-[var(--viz-ink-2)] text-[11px] tabular-nums">
                    {fmtNum(t)}
                  </text>
                </g>
              ))}
              {days.map((d, i) =>
                i % xTickEvery === 0 || i === last ? (
                  (i === last || last - i >= xTickEvery * 0.6) && (
                    <text key={d} x={x(i)} y={h + 18} textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"} className="fill-[var(--viz-ink-2)] text-[11px]">
                      {shortDate(d)}
                    </text>
                  )
                ) : null,
              )}
              {active !== null && <line x1={x(active)} x2={x(active)} y1={0} y2={h} stroke="var(--viz-ink-2)" strokeWidth={1} shapeRendering="crispEdges" />}
              {paths.map((p, i) => (
                <path key={series[i].key} d={p} fill="none" stroke={SERIES[i]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {series.map((s, i) => (
                <circle key={s.key} cx={x(active ?? last)} cy={y(s.values[active ?? last] ?? 0)} r={4} fill={SERIES[i]} stroke="var(--viz-surface)" strokeWidth={2} />
              ))}
              {labelsFit &&
                ends.map(({ i, y: ey, s }) => (
                  <text key={s.key} x={w + 10} y={ey} dy="0.32em" className="fill-[var(--viz-ink)] text-[11px] font-semibold">
                    {fmtNum(s.values[last] ?? 0)}
                    <tspan className="fill-[var(--viz-ink-2)] font-normal"> {s.label.toLowerCase()}</tspan>
                  </text>
                ))}
            </g>
          </svg>
          {/* Hit layer bigger than the marks: the whole plot area, pointer + keyboard. */}
          <div
            tabIndex={0}
            role="slider"
            aria-label={`${ariaLabel}. Use the arrow keys to read each day.`}
            aria-valuemin={0}
            aria-valuemax={last}
            aria-valuenow={active ?? last}
            aria-valuetext={
              active === null ? undefined : `${longDate(days[active])}: ${series.map((s) => `${full.format(s.values[active] ?? 0)} ${s.label.toLowerCase()}`).join(", ")}`
            }
            className="absolute rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            style={{ left: m.left, top: m.top, width: w, height: h }}
            onPointerMove={(e: PointerEvent) => pick(e.clientX)}
            onPointerDown={(e: PointerEvent) => pick(e.clientX)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive((a) => a ?? last)}
            onBlur={() => setActive(null)}
            onKeyDown={onKey}
          />
          {active !== null && (
            <div
              className="pointer-events-none absolute top-1 z-10 min-w-36 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900"
              style={{ left: Math.min(Math.max(tipLeft - 72, 0), width - 160) }}
              aria-hidden="true"
            >
              <p className="mb-1 font-medium text-[var(--viz-ink-2)]">{longDate(days[active])}</p>
              {series.map((s, i) => (
                <p key={s.key} className="flex items-center gap-2">
                  <svg width="12" height="4" aria-hidden="true">
                    <line x1="1" y1="2" x2="11" y2="2" stroke={SERIES[i]} strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <span className="font-semibold tabular-nums text-[var(--viz-ink)]">{full.format(s.values[active] ?? 0)}</span>
                  <span className="text-[var(--viz-ink-2)]">{s.label}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Ranked bars (compare magnitude; one hue) ────────────────────────────────

export function RankedBars({ items, empty }: { items: Array<{ key: string; label: string; value: number; href?: string; note?: string }>; empty: string }) {
  if (!items.length) return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ol className={cn("space-y-3", VIZ_ROOT)}>
      {items.map((it) => (
        <li key={it.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            {it.href ? (
              <AppLink href={it.href} className="min-w-0 truncate font-medium text-[var(--viz-ink)] hover:underline" title={it.label}>
                {it.label}
              </AppLink>
            ) : (
              <span className="min-w-0 truncate font-medium text-[var(--viz-ink)]" title={it.label}>
                {it.label}
              </span>
            )}
            <span className="shrink-0 font-semibold tabular-nums text-[var(--viz-ink)]">
              {full.format(it.value)}
              {it.note && <span className="ml-1 font-normal text-[var(--viz-ink-2)]">{it.note}</span>}
            </span>
          </div>
          <div className="h-2" aria-hidden="true">
            <div className="h-2 rounded-r bg-[var(--viz-s1)]" style={{ width: `${Math.max(1.5, (it.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

// ── Split (one whole into parts, read beside its figures) ───────────────────

export function SplitBar({ parts, empty }: { parts: Array<{ key: string; label: string; value: number }>; empty: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (!total) return <p className="py-4 text-center text-sm text-slate-500">{empty}</p>;
  const shown = parts.slice(0, 3); // validated all-pairs cap: three slots
  const rest = parts.slice(3).reduce((a, p) => a + p.value, 0);
  const rows = rest ? [...shown, { key: "other", label: "Other", value: rest }] : shown;
  const color = (i: number) => (i < 3 ? SERIES[i] : "var(--viz-ink-2)");
  return (
    <div className={VIZ_ROOT}>
      <div className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={rows.map((r) => `${r.label} ${Math.round((r.value / total) * 100)}%`).join(", ")}>
        {rows.map((r, i) =>
          r.value > 0 ? <div key={r.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: r.value, flexBasis: 0, background: color(i) }} /> : null,
        )}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color(i) }} aria-hidden="true" />
            <span className="flex-1 text-[var(--viz-ink)]">{r.label}</span>
            <span className="font-semibold tabular-nums text-[var(--viz-ink)]">{full.format(r.value)}</span>
            <span className="w-10 text-right tabular-nums text-[var(--viz-ink-2)]">{Math.round((r.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
