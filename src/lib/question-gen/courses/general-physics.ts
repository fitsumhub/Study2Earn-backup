/** General Physics — facts and calculation generators for each chapter mock exam. */

import { articleFor, cap, exact, frac, num, sci, sup } from "../format";
import { gen, numItem, pairGen } from "../helpers";
import type { CourseSpec, FactRow, GenItem, Generator } from "../types";

const G = 9.8;
const G_NOTE = "(Take g = 9.8 m/s².)";
const K = 9.0e9; // Coulomb constant
const GRAV = 6.67e-11;
const E_CHARGE = 1.6e-19;
const DEG = Math.PI / 180;
const pos = (xs: number[]) => xs.filter((x) => Number.isFinite(x) && x > 0);

/** "2F/9", "F/4", "4F" or "F" for a ratio n/d of an original quantity F. */
function ratioText(n: number, d: number, symbol = "F"): string {
  const f = frac(n, d);
  if (f === "1") return symbol;
  if (!f.includes("/")) return `${f}${symbol}`;
  const [a, b] = f.split("/");
  return a === "1" ? `${symbol}/${b}` : `${a}${symbol}/${b}`;
}

function textItem(q: string, a: string, w: string[], why: string): GenItem {
  return { q, a, w, why };
}

/* ───────────────────────── ch-1 Units & Measurement ───────────────────────── */

const unitsFacts: FactRow[] = [
  ["the metre", "the SI base unit of length", undefined, "unit"],
  ["the kilogram", "the SI base unit of mass", undefined, "unit"],
  ["the second", "the SI base unit of time", undefined, "unit"],
  ["the ampere", "the SI base unit of electric current", undefined, "unit"],
  ["the kelvin", "the SI base unit of thermodynamic temperature", undefined, "unit"],
  ["the mole", "the SI base unit of amount of substance", undefined, "unit"],
  ["the candela", "the SI base unit of luminous intensity", undefined, "unit"],
  ["the newton", "the derived SI unit of force, equal to 1 kg·m/s²", undefined, "unit"],
  ["the joule", "the derived SI unit of work and energy, equal to 1 N·m", undefined, "unit"],
  ["the watt", "the derived SI unit of power, equal to 1 J/s", undefined, "unit"],
  ["the pascal", "the derived SI unit of pressure, equal to 1 N/m²", undefined, "unit"],
  ["the coulomb", "the derived SI unit of electric charge, equal to 1 A·s", undefined, "unit"],
  [
    "the hertz",
    "the derived SI unit of frequency, equal to one cycle per second",
    undefined,
    "unit",
  ],
  [
    "a scalar quantity",
    "a quantity that has magnitude only, such as mass, time or energy",
    "The temperature of a classroom is 24 °C.",
  ],
  [
    "a vector quantity",
    "a quantity that has both magnitude and direction, such as displacement, velocity or force",
    "A plane flies 300 km towards the north-east.",
  ],
  [
    "accuracy",
    "how close a measurement is to the true or accepted value",
    "A thermometer reads 99.9 °C in pure boiling water at sea level.",
  ],
  [
    "precision",
    "how close repeated measurements are to one another, whether or not they are correct",
    "Five readings of the same length are 12.31, 12.32, 12.31, 12.30 and 12.31 cm.",
  ],
  [
    "systematic error",
    "an error that shifts every reading in the same direction, often caused by a faulty or badly zeroed instrument",
    "A balance shows 0.5 g with nothing on it, so every mass recorded is 0.5 g too high.",
  ],
  [
    "random error",
    "unpredictable scatter of readings above and below the true value, reduced by averaging many readings",
    "Reaction time makes stopwatch readings of the same pendulum swing vary slightly each time.",
  ],
  [
    "parallax error",
    "an error caused by reading a scale from an angle instead of looking straight at it",
    "A student reads a measuring cylinder with her eye above the liquid level instead of level with it.",
  ],
  [
    "dimensional analysis",
    "checking whether an equation is correct by comparing the dimensions (M, L, T) on both sides",
  ],
  [
    "significant figures",
    "the digits in a measurement that are known reliably, plus the first estimated digit",
  ],
  [
    "a vernier caliper",
    "an instrument with a main scale and a sliding scale, used to measure lengths such as an inside diameter to about 0.1 mm",
  ],
  [
    "a micrometer screw gauge",
    "an instrument with a rotating thimble, used to measure small thicknesses such as a wire's diameter to about 0.01 mm",
  ],
];

const PREFIXES = [
  ["kilo", "k", 3],
  ["centi", "c", -2],
  ["milli", "m", -3],
  ["micro", "µ", -6],
  ["nano", "n", -9],
  ["mega", "M", 6],
  ["giga", "G", 9],
] as const;

const MASS_UNITS = [
  ["mg", "milligrams", -6],
  ["g", "grams", -3],
  ["µg", "micrograms", -9],
  ["t", "tonnes", 3],
] as const;

const DIMENSIONS: ReadonlyArray<readonly [string, string, string]> = [
  ["velocity", "[L T⁻¹]", "displacement ÷ time"],
  ["acceleration", "[L T⁻²]", "velocity ÷ time"],
  ["force", "[M L T⁻²]", "mass × acceleration"],
  ["energy", "[M L² T⁻²]", "force × distance"],
  ["power", "[M L² T⁻³]", "energy ÷ time"],
  ["pressure", "[M L⁻¹ T⁻²]", "force ÷ area"],
  ["momentum", "[M L T⁻¹]", "mass × velocity"],
  ["density", "[M L⁻³]", "mass ÷ volume"],
  ["frequency", "[T⁻¹]", "1 ÷ time"],
  ["area", "[L²]", "length × length"],
  ["volume", "[L³]", "length × length × length"],
];

const unitsGens: Generator[] = [
  gen("speed-conversion", (r) => {
    if (r.next() < 0.5) {
      const kmh = 18 * r.int(1, 12);
      const ms = kmh / 3.6;
      return numItem({
        q: `Convert ${kmh} km/h to metres per second.`,
        ans: ms,
        unit: "m/s",
        wrong: [kmh * 3.6, kmh / 60, (kmh * 1000) / 60, kmh / 1000],
        why: `1 km/h = 1000 m ÷ 3600 s, so divide by 3.6: ${kmh} ÷ 3.6 = ${num(ms)} m/s.`,
      });
    }
    const ms = 5 * r.int(1, 12);
    const kmh = ms * 3.6;
    return numItem({
      q: `Convert ${ms} m/s to kilometres per hour.`,
      ans: kmh,
      unit: "km/h",
      wrong: [ms / 3.6, ms * 60, ms * 1000, ms * 36],
      why: `Multiply by 3.6 (because 1 m/s = 3.6 km/h): ${ms} × 3.6 = ${num(kmh)} km/h.`,
    });
  }),
  gen("prefix", (r) => {
    const value = r.int(11, 99) / 10;
    if (r.next() < 0.35) {
      const [sym, name, p] = r.pick(MASS_UNITS);
      const ans = value * 10 ** p;
      return numItem({
        q: `Express ${num(value)} ${sym} in kilograms.`,
        ans,
        unit: "kg",
        format: (x) => sci(x, 2),
        wrong: [value * 10 ** (p + 3), value * 10 ** (p - 3), value * 10 ** -p],
        why: `1 kg = 1000 g. ${num(value)} ${name} = ${sci(ans, 2)} kg.`,
      });
    }
    const [name, sym, p] = r.pick(PREFIXES);
    const ans = value * 10 ** p;
    return numItem({
      q: `Express ${num(value)} ${sym}m in metres.`,
      ans,
      unit: "m",
      format: (x) => sci(x, 2),
      wrong: [
        value * 10 ** (p + 3),
        value * 10 ** (p - 3),
        value * 10 ** -p,
        value * 10 ** (p + 1),
      ],
      why: `The prefix ${name} (${sym}) means × 10${sup(p)}, so ${num(value)} ${sym}m = ${sci(ans, 2)} m.`,
    });
  }),
  gen("area-volume", (r) => {
    const kind = r.int(0, 2);
    if (kind === 0) {
      const a = r.int(2, 9) * 10;
      const b = r.int(2, 9) * 5;
      const cm2 = a * b;
      const ans = cm2 * 1e-4;
      return numItem({
        q: `A rectangular sheet measures ${a} cm by ${b} cm. What is its area in square metres?`,
        ans,
        unit: "m²",
        wrong: [cm2 * 1e-2, cm2 * 1e-6, cm2 * 1e-3],
        why: `Area = ${a} × ${b} = ${num(cm2)} cm². 1 m² = 10,000 cm², so the area is ${num(cm2)} ÷ 10,000 = ${num(ans)} m².`,
      });
    }
    if (kind === 1) {
      const v = r.int(2, 99) * 50;
      const ans = v * 1e-6;
      return numItem({
        q: `A box has a volume of ${num(v)} cm³. What is this volume in cubic metres?`,
        ans,
        unit: "m³",
        format: (x) => sci(x, 3),
        wrong: [v * 1e-3, v * 1e-2, v * 1e-4],
        why: `1 m³ = 10⁶ cm³, so ${num(v)} cm³ = ${num(v)} × 10⁻⁶ m³ = ${sci(ans)} m³.`,
      });
    }
    const litres = r.int(2, 60) * 5;
    const ans = litres * 1e-3;
    return numItem({
      q: `A water tank holds ${litres} litres. What is this volume in cubic metres?`,
      ans,
      unit: "m³",
      wrong: [litres * 1e-6, litres * 1e3, litres * 1e-2],
      why: `1 m³ = 1000 L, so ${litres} L = ${litres} ÷ 1000 = ${num(ans)} m³.`,
    });
  }),
  gen("sig-figs", (r) => {
    const n = r.int(2, 5);
    const digits = [r.int(1, 9), ...Array.from({ length: n - 1 }, () => r.int(0, 9))];
    let text: string;
    if (r.next() < 0.5) {
      text = `0.${"0".repeat(r.int(0, 2))}${digits.join("")}`;
    } else {
      if (n < 3) return null;
      const k = r.int(1, n - 1);
      text = `${digits.slice(0, k).join("")}.${digits.slice(k).join("")}`;
    }
    return numItem({
      q: `How many significant figures are in the measurement ${text} m?`,
      ans: n,
      format: (x) => String(x),
      wrong: [n - 1, n + 1, n + 2, n + 3],
      why: `Leading zeros are not significant; non-zero digits, zeros between them and trailing zeros after the decimal point are. So ${text} has ${n} significant figures.`,
    });
  }),
  gen("percent-error", (r) => {
    const cases = [
      { what: "the acceleration due to gravity", unit: "m/s²", truth: 9.8, step: 0.1, dp: 1 },
      {
        what: "the length of a rod whose true length is 50.0 cm",
        unit: "cm",
        truth: 50,
        step: 0.2,
        dp: 1,
      },
      {
        what: "the boiling point of pure water at sea level",
        unit: "°C",
        truth: 100,
        step: 0.5,
        dp: 1,
      },
      { what: "a standard 200 g mass", unit: "g", truth: 200, step: 1, dp: 0 },
      { what: "the speed of sound in air at 20 °C", unit: "m/s", truth: 343, step: 2, dp: 0 },
    ];
    const c = r.pick(cases);
    const measured = Number(
      (c.truth + c.step * r.int(1, 8) * (r.next() < 0.5 ? -1 : 1)).toFixed(c.dp),
    );
    const err = Math.abs(measured - c.truth);
    const ans = (err / c.truth) * 100;
    return numItem({
      q: `A student measures ${c.what} as ${exact(measured)} ${c.unit}. The accepted value is ${exact(c.truth)} ${c.unit}. What is the percentage error?`,
      ans,
      format: (x) => `${num(x)}%`,
      wrong: [(err / measured) * 100, err, (measured / c.truth) * 100, ans * 10],
      why: `Percentage error = |measured − accepted| ÷ accepted × 100 = ${num(err)} ÷ ${num(c.truth)} × 100 = ${num(ans)}%.`,
    });
  }),
  gen("density", (r) => {
    const materials = [
      ["aluminium", 2.7],
      ["iron", 7.9],
      ["copper", 8.9],
      ["glass", 2.5],
      ["lead", 11.3],
      ["ice", 0.92],
    ] as const;
    const [name, rho] = r.pick(materials);
    const v = r.int(2, 40) * 10;
    const m = Number((rho * v).toFixed(1));
    const d = m / v;
    if (r.next() < 0.5) {
      return numItem({
        q: `A block of ${name} has a mass of ${exact(m)} g and a volume of ${v} cm³. What is its density in g/cm³?`,
        ans: d,
        unit: "g/cm³",
        wrong: [v / m, m * v, d * 1000],
        why: `Density = mass ÷ volume = ${exact(m)} ÷ ${v} = ${num(d)} g/cm³.`,
      });
    }
    return numItem({
      q: `A block of ${name} has a mass of ${exact(m)} g and a volume of ${v} cm³. What is its density in kg/m³?`,
      ans: d * 1000,
      unit: "kg/m³",
      wrong: [d, d / 1000, (v / m) * 1000, d * 100],
      why: `Density = ${exact(m)} ÷ ${v} = ${num(d)} g/cm³. Since 1 g/cm³ = 1000 kg/m³, that is ${num(d * 1000)} kg/m³.`,
    });
  }),
  pairGen(
    "dimensions",
    DIMENSIONS.map(([q, d]) => [q, d] as const),
    {
      ask: (p) => `What are the dimensions of ${p}?`,
      askReverse: (a) => `Which physical quantity has the dimensions ${a}?`,
      capitalize: true,
      explain: (p, a) => {
        const how = DIMENSIONS.find(([q]) => q === p)?.[2] ?? "";
        return `${cap(p)} = ${how}, so its dimensions are ${a}.`;
      },
    },
  ),
  gen("sci-notation", (r) => {
    const mant = r.int(101, 999) / 100;
    const e = r.pick([-7, -6, -5, -4, -3, -2, 3, 4, 5, 6, 7, 8]);
    const value = mant * 10 ** e;
    const written = e < 0 ? value.toFixed(-e + 2) : num(Math.round(value));
    return numItem({
      q: `Write ${written} in scientific notation.`,
      ans: value,
      format: (x) => sci(x, 3),
      wrong: [mant * 10 ** (e + 1), mant * 10 ** (e - 1), mant * 10 ** -e],
      why: `Move the decimal point until one non-zero digit is in front of it: ${written} = ${sci(value, 3)}.`,
    });
  }),
];

/* ───────────────────────── ch-2 Kinematics ───────────────────────── */

const kinematicsFacts: FactRow[] = [
  ["distance", "the total length of the path travelled, a scalar quantity"],
  [
    "displacement",
    "the straight-line change in position from start to finish, including direction",
    "A runner completes one full lap of a 400 m track and ends where she started, so this quantity is zero.",
  ],
  ["speed", "the rate of change of distance with time"],
  ["velocity", "the rate of change of displacement with time, including direction"],
  ["acceleration", "the rate of change of velocity with time"],
  [
    "free fall",
    "motion under gravity alone, with a downward acceleration of about 9.8 m/s² and no air resistance",
    "A coin dropped inside a long vacuum tube falls at the same rate as a feather.",
  ],
  [
    "projectile motion",
    "motion of an object launched into the air that has constant horizontal velocity and constant downward acceleration",
    "A football kicked from the ground follows a curved path and lands further down the field.",
  ],
  [
    "uniform motion",
    "motion in a straight line at constant velocity, so the acceleration is zero",
    "A train moves along a straight track covering exactly 20 m every second.",
  ],
  [
    "instantaneous velocity",
    "the velocity at one particular moment, given by the slope of the tangent to a position–time graph",
    "A car's speedometer shows 60 km/h at the moment it passes a sign.",
  ],
  ["average velocity", "the total displacement divided by the total time taken"],
  [
    "relative velocity",
    "the velocity of an object as measured by an observer who is also moving",
    "To a passenger in a bus moving at 50 km/h, a car moving at 60 km/h in the same direction seems to move at 10 km/h.",
  ],
  [
    "deceleration",
    "an acceleration that acts opposite to the motion, so the object slows down",
    "A minibus brakes as it approaches a stop and its speed falls from 15 m/s to 0.",
  ],
  [
    "the range of a projectile",
    "the horizontal distance it travels before returning to its launch height, largest at a launch angle of 45° on level ground",
  ],
];

const MOTION_GRAPHS: ReadonlyArray<readonly [string, string, string]> = [
  ["the slope of a position–time graph", "velocity", "slope = change in position ÷ time"],
  ["the slope of a velocity–time graph", "acceleration", "slope = change in velocity ÷ time"],
  ["the area under a velocity–time graph", "displacement", "area = velocity × time"],
  ["the area under an acceleration–time graph", "change in velocity", "area = acceleration × time"],
  [
    "a horizontal line on a position–time graph",
    "an object at rest",
    "the position does not change",
  ],
  [
    "a horizontal line on a velocity–time graph",
    "motion at constant velocity",
    "the velocity does not change",
  ],
];

const kinematicsGens: Generator[] = [
  pairGen(
    "motion-graphs",
    MOTION_GRAPHS.map(([feature, meaning]) => [feature, meaning] as const),
    {
      ask: (feature) => `What does ${feature} represent?`,
      askReverse: (meaning) => `Which feature of a motion graph represents ${meaning}?`,
      capitalize: true,
      explain: (feature, meaning) => {
        const reason = MOTION_GRAPHS.find(([f]) => f === feature)?.[2] ?? "";
        return `${cap(feature)} represents ${meaning}: ${reason}.`;
      },
    },
  ),
  gen("acceleration", (r) => {
    const u = r.int(0, 10) * 2;
    const a = r.pick([0.5, 1, 1.5, 2, 2.5, 3, 4]);
    const t = r.int(2, 10);
    const v = u + a * t;
    return numItem({
      q:
        u === 0
          ? `A car starts from rest and reaches ${num(v)} m/s in ${t} s with uniform acceleration. What is its acceleration?`
          : `A car accelerates uniformly from ${u} m/s to ${num(v)} m/s in ${t} s. What is its acceleration?`,
      ans: a,
      unit: "m/s²",
      wrong: pos([(u + v) / t, v / t, (v - u) * t, (v - u) / (2 * t)]),
      why: `a = (v − u) ÷ t = (${num(v)} − ${u}) ÷ ${t} = ${num(a)} m/s².`,
    });
  }),
  gen("final-velocity", (r) => {
    const u = r.int(1, 10) * 2;
    const a = r.pick([0.5, 1, 1.5, 2, 2.5, 3]);
    const t = r.int(2, 10);
    const v = u + a * t;
    return numItem({
      q: `A car moving at ${u} m/s accelerates uniformly at ${num(a)} m/s² for ${t} s. What is its final speed?`,
      ans: v,
      unit: "m/s",
      wrong: [u + a, a * t, u * a * t, u + 0.5 * a * t * t],
      why: `v = u + at = ${u} + ${num(a)} × ${t} = ${num(v)} m/s.`,
    });
  }),
  gen("displacement", (r) => {
    const u = r.int(0, 10) * 2;
    const a = r.pick([1, 2, 3, 4]);
    const t = r.int(2, 10);
    const s = u * t + 0.5 * a * t * t;
    return numItem({
      q: `${u === 0 ? "Starting from rest, a" : `Moving at ${u} m/s, a`} motorbike accelerates uniformly at ${a} m/s² for ${t} s. How far does it travel in that time?`,
      ans: s,
      unit: "m",
      wrong: pos([u * t + a * t * t, u * t, 0.5 * a * t * t + u, (u + a * t) * t, 0.5 * a * t]),
      why: `s = ut + ½at² = ${u} × ${t} + ½ × ${a} × ${t}² = ${num(s)} m.`,
    });
  }),
  gen("v-squared", (r) => {
    const a = r.pick([1, 2, 4, 5]);
    const v = r.int(2, 15) * 2;
    const s = (v * v) / (2 * a);
    return numItem({
      q: `A car starts from rest and accelerates uniformly at ${a} m/s² over a distance of ${exact(s)} m. What is its final speed?`,
      ans: v,
      unit: "m/s",
      wrong: [2 * a * s, Math.sqrt(a * s), a * s, v * 2],
      why: `v² = u² + 2as = 0 + 2 × ${a} × ${exact(s)} = ${num(v * v)}, so v = √${num(v * v)} = ${v} m/s.`,
    });
  }),
  gen("braking", (r) => {
    const u = r.int(5, 15) * 2;
    const d = r.pick([2, 4, 5, 8]);
    const s = (u * u) / (2 * d);
    return numItem({
      q: `A bus travelling at ${u} m/s brakes with a constant deceleration of ${d} m/s². How far does it travel before stopping?`,
      ans: s,
      unit: "m",
      wrong: [(u * u) / d, u / (2 * d), (u * d) / 2, u / d],
      why: `v² = u² − 2as with v = 0, so s = u² ÷ 2a = ${u}² ÷ (2 × ${d}) = ${num(s)} m.`,
    });
  }),
  gen("fall-time", (r) => {
    const h = r.int(2, 40) * 5;
    const t = Math.sqrt((2 * h) / G);
    return numItem({
      q: `A stone is dropped from rest from a cliff ${h} m high. Ignoring air resistance, how long does it take to reach the ground? ${G_NOTE}`,
      ans: t,
      unit: "s",
      wrong: [Math.sqrt(h / G), (2 * h) / G, h / G, 2 * t],
      why: `h = ½gt², so t = √(2h ÷ g) = √(2 × ${h} ÷ 9.8) = ${num(t)} s.`,
    });
  }),
  gen("fall-speed", (r) => {
    const h = r.int(1, 40) * 5;
    const v = Math.sqrt(2 * G * h);
    return numItem({
      q: `An object falls freely from rest through ${h} m. What is its speed just before it hits the ground? ${G_NOTE}`,
      ans: v,
      unit: "m/s",
      wrong: [2 * G * h, G * h, Math.sqrt(G * h), Math.sqrt(2 * h)],
      why: `v² = 2gh, so v = √(2 × 9.8 × ${h}) = ${num(v)} m/s.`,
    });
  }),
  gen("max-height", (r) => {
    const u = r.int(2, 15) * 2;
    const H = (u * u) / (2 * G);
    return numItem({
      q: `A ball is thrown straight up at ${u} m/s. Ignoring air resistance, what maximum height does it reach? ${G_NOTE}`,
      ans: H,
      unit: "m",
      wrong: [(u * u) / G, u / (2 * G), (u * u * G) / 2, u / G],
      why: `At the top v = 0, so H = u² ÷ 2g = ${u}² ÷ (2 × 9.8) = ${num(H)} m.`,
    });
  }),
  gen("flight-time", (r) => {
    const u = r.int(2, 15) * 2;
    const up = u / G;
    const total = r.next() < 0.5;
    return numItem({
      q: total
        ? `A ball is thrown straight up at ${u} m/s and caught at the same height. How long is it in the air? ${G_NOTE}`
        : `A ball is thrown straight up at ${u} m/s. How long does it take to reach its highest point? ${G_NOTE}`,
      ans: total ? 2 * up : up,
      unit: "s",
      wrong: [total ? up : 2 * up, u * G, u / (2 * G), (u * u) / (2 * G)],
      why: total
        ? `Time to the top = u ÷ g = ${num(up)} s, and the fall back takes as long, so the total is ${num(2 * up)} s.`
        : `At the top v = 0, so t = u ÷ g = ${u} ÷ 9.8 = ${num(up)} s.`,
    });
  }),
  gen("average-speed", (r) => {
    const d1 = r.int(2, 12) * 10;
    const t1 = r.int(1, 4);
    const d2 = r.int(2, 12) * 10;
    const t2 = r.int(1, 4);
    const ans = (d1 + d2) / (t1 + t2);
    const meanOfSpeeds = (d1 / t1 + d2 / t2) / 2;
    if (Math.abs(meanOfSpeeds - ans) < 0.05) return null;
    return numItem({
      q: `A minibus travels ${d1} km in ${t1} h, then ${d2} km in ${t2} h. What is its average speed for the whole trip?`,
      ans,
      unit: "km/h",
      wrong: [meanOfSpeeds, (d1 + d2) / (t1 * t2), d1 / t1 + d2 / t2],
      why: `Average speed = total distance ÷ total time = (${d1} + ${d2}) ÷ (${t1} + ${t2}) = ${num(ans)} km/h. Averaging the two speeds is wrong because the times differ.`,
    });
  }),
  gen("projectile-range", (r) => {
    const u = r.int(5, 15) * 2;
    const theta = r.pick([15, 30, 45, 60, 75]);
    const s2 = Math.sin(2 * theta * DEG);
    const range = (u * u * s2) / G;
    return numItem({
      q: `A ball is kicked at ${u} m/s at ${theta}° above the horizontal on level ground. Ignoring air resistance, what is its horizontal range? ${G_NOTE}`,
      ans: range,
      unit: "m",
      wrong: [
        (u * u * Math.sin(theta * DEG)) / G,
        (u * u) / G,
        (u * u * s2) / (2 * G),
        (u * s2) / G,
      ],
      why: `R = u² sin 2θ ÷ g = ${u}² × sin ${2 * theta}° ÷ 9.8 = ${num(range)} m.`,
    });
  }),
  gen("horizontal-launch", (r) => {
    const h = r.pick([0.8, 1, 1.2, 1.25, 1.5, 5, 10, 20, 45]);
    const u = r.int(2, 12);
    const t = Math.sqrt((2 * h) / G);
    const x = u * t;
    const setting =
      h < 2
        ? `A ball rolls off a horizontal table ${num(h)} m high at ${u} m/s.`
        : `A stone is thrown horizontally at ${u} m/s from the top of a cliff ${num(h)} m high.`;
    return numItem({
      q: `${setting} How far from the foot of the ${h < 2 ? "table" : "cliff"} does it land? ${G_NOTE}`,
      ans: x,
      unit: "m",
      wrong: [u * Math.sqrt(h / G), (u * 2 * h) / G, u * h, x * 2],
      why: `Fall time t = √(2h ÷ g) = √(2 × ${num(h)} ÷ 9.8) = ${num(t)} s. Horizontal distance = ut = ${u} × √(2 × ${num(h)} ÷ 9.8) = ${num(x)} m.`,
    });
  }),
  gen("relative-velocity", (r) => {
    const v1 = r.int(4, 12) * 5;
    const v2 = r.int(4, 12) * 5;
    if (v1 === v2) return null;
    const towards = r.next() < 0.5;
    const hi = Math.max(v1, v2);
    const lo = Math.min(v1, v2);
    const ans = towards ? v1 + v2 : hi - lo;
    return numItem({
      q: towards
        ? `Two buses travel towards each other on a straight road at ${v1} km/h and ${v2} km/h. At what speed does the gap between them close?`
        : `A car moving at ${hi} km/h overtakes a lorry moving at ${lo} km/h in the same direction. What is the car's speed relative to the lorry?`,
      ans,
      unit: "km/h",
      wrong: [towards ? hi - lo : v1 + v2, (v1 + v2) / 2, hi, (v1 * v2) / (v1 + v2)],
      why: towards
        ? `Moving towards each other, the speeds add: ${v1} + ${v2} = ${ans} km/h.`
        : `In the same direction, subtract: ${hi} − ${lo} = ${ans} km/h.`,
    });
  }),
  gen("displacement-vector", (r) => {
    const [a, b, c] = r.pick([
      [3, 4, 5],
      [6, 8, 10],
      [5, 12, 13],
      [8, 15, 17],
      [9, 12, 15],
      [7, 24, 25],
    ] as const);
    const k = r.pick([1, 2, 5, 10, 20]);
    const [e, n, d] = r.next() < 0.5 ? [a * k, b * k, c * k] : [b * k, a * k, c * k];
    return numItem({
      q: `A student walks ${e} m east and then ${n} m north. What is the magnitude of the student's displacement?`,
      ans: d,
      unit: "m",
      wrong: [e + n, Math.abs(n - e), (e + n) / 2],
      why: `Displacement = √(${e}² + ${n}²) = ${d} m. The distance walked is ${e + n} m, but displacement is the straight line from start to finish.`,
    });
  }),
];

/* ───────────────────────── ch-3 Dynamics & Newton's Laws ───────────────────────── */

const dynamicsFacts: FactRow[] = [
  [
    "Newton's first law",
    "an object stays at rest or keeps moving at constant velocity unless a net external force acts on it",
    "Passengers lurch forward when a minibus brakes suddenly.",
  ],
  [
    "Newton's second law",
    "the net force on an object equals its mass multiplied by its acceleration",
    "The same push makes an empty trolley speed up faster than a fully loaded one.",
  ],
  [
    "Newton's third law",
    "when one object exerts a force on another, the second exerts an equal and opposite force on the first",
    "A swimmer pushes backwards on the wall of the pool and is pushed forwards.",
  ],
  [
    "inertia",
    "the tendency of an object to resist any change in its motion, which depends on its mass",
  ],
  ["net force", "the vector sum of all the forces acting on an object"],
  [
    "the normal force",
    "the contact force a surface exerts on an object, acting perpendicular to the surface",
    "A table pushes up on a book resting on it.",
  ],
  [
    "static friction",
    "the friction that stops a resting object from starting to slide",
    "A heavy cupboard does not move when a child pushes it gently.",
  ],
  [
    "kinetic friction",
    "the friction that opposes an object that is already sliding over a surface",
  ],
  [
    "the coefficient of friction",
    "the ratio of the friction force to the normal force between two surfaces",
  ],
  ["weight", "the gravitational force on an object, equal to its mass times g"],
  ["mass", "the amount of matter in an object, which is the same everywhere in the universe"],
  ["momentum", "the product of an object's mass and its velocity"],
  [
    "impulse",
    "the product of a force and the time for which it acts, equal to the change in momentum",
    "Airbags lengthen the time a passenger takes to stop in a crash, which reduces the force.",
  ],
  [
    "the conservation of momentum",
    "in a closed system with no external force, the total momentum stays constant",
    "A rifle kicks backwards as the bullet shoots forwards.",
  ],
  ["tension", "the pulling force transmitted through a string, rope or cable"],
  ["equilibrium", "the state of an object when the net force on it is zero"],
  [
    "terminal velocity",
    "the constant speed reached when air resistance on a falling object balances its weight",
    "A skydiver stops speeding up and falls at a steady speed.",
  ],
  [
    "an inelastic collision",
    "a collision in which momentum is conserved but some kinetic energy is changed into other forms",
    "Two cars crash and move off locked together.",
  ],
];

const dynamicsGens: Generator[] = [
  gen("newton-second", (r) => {
    const m = r.pick([2, 4, 5, 8, 10, 12, 20, 25, 50]);
    const a = r.pick([0.5, 1.5, 2, 2.5, 3, 4, 6]);
    const F = m * a;
    const mode = r.int(0, 2);
    if (mode === 0) {
      return numItem({
        q: `What net force gives a ${m} kg trolley an acceleration of ${num(a)} m/s²?`,
        ans: F,
        unit: "N",
        wrong: [m / a, a / m, m + a],
        why: `F = ma = ${m} × ${num(a)} = ${num(F)} N.`,
      });
    }
    if (mode === 1) {
      return numItem({
        q: `A net force of ${num(F)} N acts on a ${m} kg box. What is its acceleration?`,
        ans: a,
        unit: "m/s²",
        wrong: pos([F * m, m / F, F - m]),
        why: `a = F ÷ m = ${num(F)} ÷ ${m} = ${num(a)} m/s².`,
      });
    }
    return numItem({
      q: `A net force of ${num(F)} N gives an object an acceleration of ${num(a)} m/s². What is its mass?`,
      ans: m,
      unit: "kg",
      wrong: pos([F * a, a / F, F - a]),
      why: `m = F ÷ a = ${num(F)} ÷ ${num(a)} = ${m} kg.`,
    });
  }),
  gen("weight", (r) => {
    const m = r.int(40, 95);
    if (r.next() < 0.3) {
      return numItem({
        q: `An astronaut has a mass of ${m} kg on Earth. What is the astronaut's mass on the Moon, where g = 1.6 m/s²?`,
        ans: m,
        unit: "kg",
        wrong: [(m * 1.6) / 9.8, m * 1.6, m * 9.8],
        why: `Mass is the amount of matter and does not change from place to place, so it stays ${m} kg. Only the weight changes (on the Moon it is ${num(m * 1.6)} N).`,
      });
    }
    const W = m * G;
    return numItem({
      q: `What is the weight of a ${m} kg student on Earth? ${G_NOTE}`,
      ans: W,
      unit: "N",
      wrong: [m, m / G, m * 10, m * 1.6],
      why: `W = mg = ${m} × 9.8 = ${num(W)} N.`,
    });
  }),
  gen("friction-acceleration", (r) => {
    const m = r.pick([5, 10, 20, 25, 40, 50]);
    const mu = r.pick([0.1, 0.2, 0.25, 0.3, 0.4]);
    const f = mu * m * G;
    const F = Math.ceil((f * r.pick([1.5, 2, 2.5, 3])) / 10) * 10;
    const a = (F - f) / m;
    return numItem({
      q: `A ${m} kg crate is pulled across a level floor by a horizontal force of ${F} N. The coefficient of kinetic friction is ${mu}. What is the crate's acceleration? ${G_NOTE}`,
      ans: a,
      unit: "m/s²",
      wrong: [F / m, (F + f) / m, mu * G, (F - mu * m) / m],
      why: `Friction f = μmg = ${mu} × ${m} × 9.8 = ${exact(f)} N. a = (F − f) ÷ m = (${F} − ${exact(f)}) ÷ ${m} = ${num(a)} m/s².`,
    });
  }),
  gen("friction-force", (r) => {
    const m = r.int(2, 20) * 5;
    const mu = r.pick([0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5]);
    const f = mu * m * G;
    return numItem({
      q: `A ${m} kg box slides across a level floor. The coefficient of kinetic friction is ${mu}. What is the friction force on the box? ${G_NOTE}`,
      ans: f,
      unit: "N",
      wrong: [mu * m, m * G, (m * G) / mu, mu * G],
      why: `f = μN = μmg = ${mu} × ${m} × 9.8 = ${num(f)} N.`,
    });
  }),
  gen("contact-force", (r) => {
    const m1 = r.int(1, 8);
    const m2 = r.int(1, 8);
    const F = r.int(2, 12) * 5;
    const a = F / (m1 + m2);
    const P = m2 * a;
    return numItem({
      q: `Blocks of ${m1} kg and ${m2} kg sit side by side on a frictionless floor. A ${F} N force pushes the ${m1} kg block, which pushes the ${m2} kg block. What force does the ${m1} kg block exert on the ${m2} kg block?`,
      ans: P,
      unit: "N",
      wrong: [F, m1 * a, F / 2, (m2 * F) / m1],
      why: `Both blocks move together: a = F ÷ (m₁ + m₂) = ${F} ÷ ${m1 + m2} = ${num(a)} m/s². The ${m2} kg block needs F = m₂a = ${m2} × ${F} ÷ ${m1 + m2} = ${num(P)} N.`,
    });
  }),
  gen("momentum", (r) => {
    const objects = [
      ["a 0.15 kg cricket ball", 0.15, 10, 40],
      ["a 0.45 kg football", 0.45, 5, 30],
      ["a 60 kg runner", 60, 3, 10],
      ["a 1,200 kg car", 1200, 5, 30],
      ["a 2,000 kg truck", 2000, 5, 25],
    ] as const;
    const [label, m, lo, hi] = r.pick(objects);
    const v = r.int(lo, hi);
    const p = m * v;
    return numItem({
      q: `What is the momentum of ${label} moving at ${v} m/s?`,
      ans: p,
      unit: "kg·m/s",
      wrong: [0.5 * m * v, m / v, 0.5 * m * v * v, m * v * v],
      why: `p = mv = ${num(m)} × ${v} = ${num(p)} kg·m/s.`,
    });
  }),
  gen("impulse", (r) => {
    const m = r.pick([0.06, 0.15, 0.2, 0.45]);
    const u = r.int(5, 30);
    const v = r.int(5, 30);
    const J = m * (u + v);
    return numItem({
      q: `A ${num(m)} kg ball moving at ${u} m/s hits a wall and bounces straight back at ${v} m/s. What is the magnitude of the impulse on the ball?`,
      ans: J,
      unit: "N·s",
      wrong: pos([m * Math.abs(u - v), m * u, m * v, (m * (u + v)) / 2]),
      why: `Taking the first direction as positive, Δp = m(−v) − m(u), so |J| = m(u + v) = ${num(m)} × (${u} + ${v}) = ${num(J)} N·s.`,
    });
  }),
  gen("impulse-force", (r) => {
    const m = r.pick([0.4, 0.43, 0.45, 0.5]);
    const v = r.int(10, 30);
    const dt = r.pick([0.008, 0.01, 0.02, 0.05]);
    const F = (m * v) / dt;
    return numItem({
      q: `A football of mass ${num(m)} kg at rest is kicked and leaves the foot at ${v} m/s. The contact lasts ${num(dt)} s. What is the average force on the ball?`,
      ans: F,
      unit: "N",
      wrong: [m * v * dt, v / dt, m * v, (m * v) / (2 * dt)],
      why: `F = Δp ÷ Δt = (${num(m)} × ${v}) ÷ ${num(dt)} = ${num(F)} N.`,
    });
  }),
  gen("lift", (r) => {
    const m = r.int(45, 90);
    const a = r.pick([0.5, 1, 1.5, 2, 2.5]);
    const up = r.next() < 0.5;
    const N = m * (G + (up ? a : -a));
    return numItem({
      q: `A ${m} kg person stands on a bathroom scale in a lift that is accelerating ${up ? "upwards" : "downwards"} at ${num(a)} m/s². What does the scale read, in newtons? ${G_NOTE}`,
      ans: N,
      unit: "N",
      wrong: [m * (G + (up ? -a : a)), m * G, m * a, m * (G + 2 * a)],
      why: `${up ? "N − mg = ma, so N = m(g + a)" : "mg − N = ma, so N = m(g − a)"} = ${m} × ${num(G + (up ? a : -a))} = ${num(N)} N.`,
    });
  }),
  gen("incline", (r) => {
    const theta = r.pick([30, 45, 60]);
    const s = Math.sin(theta * DEG);
    const c = Math.cos(theta * DEG);
    const m = r.pick([2, 5, 10, 20]);
    if (r.next() < 0.5) {
      const a = G * s;
      return numItem({
        q: `A ${m} kg block slides down a frictionless ramp inclined at ${theta}° to the horizontal. What is its acceleration? ${G_NOTE}`,
        ans: a,
        unit: "m/s²",
        wrong: [G * c, G * Math.tan(theta * DEG), G, m * G * s],
        why: `Only the component of gravity along the slope accelerates the block, and mass cancels: a = g sin θ = 9.8 × sin ${theta}° = ${num(a)} m/s².`,
      });
    }
    const mu = r.pick([0.1, 0.2, 0.3]);
    const a = G * (s - mu * c);
    return numItem({
      q: `A ${m} kg block slides down a ramp inclined at ${theta}°. The coefficient of kinetic friction is ${mu}. What is its acceleration? ${G_NOTE}`,
      ans: a,
      unit: "m/s²",
      wrong: [G * s, G * (s + mu * c), G * (c - mu * s), G * (s - mu)],
      why: `a = g(sin θ − μ cos θ) = 9.8 × (${num(s)} − ${mu} × ${num(c)}) = ${num(a)} m/s².`,
    });
  }),
  gen("inelastic-collision", (r) => {
    const m1 = r.int(2, 20) * 100;
    const m2 = r.int(2, 20) * 100;
    const u = r.int(2, 15) * 2;
    const v = (m1 * u) / (m1 + m2);
    return numItem({
      q: `A ${num(m1)} kg truck moving at ${u} m/s hits a stationary ${num(m2)} kg car, and they move off together. What is their common speed just after the collision?`,
      ans: v,
      unit: "m/s",
      wrong: [u, u / 2, (m1 * u) / m2, (m2 * u) / (m1 + m2)],
      why: `Momentum is conserved: ${num(m1)} × ${u} = (${num(m1)} + ${num(m2)})v, so v = ${num(v)} m/s.`,
    });
  }),
  gen("tension", (r) => {
    const m = r.int(2, 20) * 50;
    const a = r.pick([0.2, 0.5, 1, 1.5, 2]);
    const up = r.next() < 0.6;
    const T = m * (G + (up ? a : -a));
    return numItem({
      q: `A crane lifts a ${num(m)} kg load. The load ${up ? "speeds up as it rises" : "slows down as it rises"}, with an acceleration of magnitude ${num(a)} m/s². What is the tension in the cable? ${G_NOTE}`,
      ans: T,
      unit: "N",
      wrong: [m * G, m * (G + (up ? -a : a)), m * a],
      why: `${up ? "The acceleration is upwards: T = m(g + a)" : "The acceleration is downwards: T = m(g − a)"} = ${num(m)} × ${num(G + (up ? a : -a))} = ${num(T)} N.`,
    });
  }),
  gen("recoil", (r) => {
    const M = r.pick([2, 3, 4, 5]);
    const mb = r.pick([0.005, 0.008, 0.01, 0.02]);
    const vb = r.int(20, 90) * 10;
    const V = (mb * vb) / M;
    return numItem({
      q: `A ${M} kg rifle fires a ${num(mb)} kg bullet at ${vb} m/s. What is the rifle's recoil speed?`,
      ans: V,
      unit: "m/s",
      wrong: [(M * vb) / mb, mb * vb * M, vb / M, mb * vb],
      why: `The total momentum stays zero: MV = mv, so V = ${num(mb)} × ${vb} ÷ ${M} = ${num(V)} m/s.`,
    });
  }),
];

/* ───────────────────────── ch-4 Work, Energy & Power ───────────────────────── */

const energyFacts: FactRow[] = [
  [
    "work",
    "the energy transferred when a force moves an object through a distance in the direction of the force",
    "A porter carries a sack up a flight of stairs.",
  ],
  ["kinetic energy", "the energy an object has because it is moving"],
  [
    "gravitational potential energy",
    "the energy an object has because of its height above a reference level",
    "Water held behind a dam high above the turbines.",
  ],
  [
    "elastic potential energy",
    "the energy stored in a stretched or compressed spring or elastic material",
    "A stretched catapult ready to launch a stone.",
  ],
  ["power", "the rate at which work is done or energy is transferred"],
  ["efficiency", "the fraction of the input energy that ends up as useful output energy"],
  [
    "the law of conservation of energy",
    "energy cannot be created or destroyed, only changed from one form to another",
    "As a swinging pendulum rises, its kinetic energy changes into potential energy.",
  ],
  [
    "the work–energy theorem",
    "the net work done on an object equals the change in its kinetic energy",
  ],
  ["the watt", "a power of one joule per second"],
  [
    "the kilowatt-hour",
    "the energy used by a 1 kW appliance running for one hour, equal to 3.6 MJ",
    "Electricity bills charge for energy in this unit.",
  ],
  [
    "a conservative force",
    "a force, such as gravity, whose work on an object does not depend on the path taken",
  ],
  [
    "a non-conservative force",
    "a force, such as friction, that turns mechanical energy into heat so that its work depends on the path",
  ],
  ["mechanical energy", "the sum of the kinetic and potential energy of an object or system"],
  ["horsepower", "a non-SI unit of power equal to about 746 W"],
  [
    "hydroelectric power",
    "electricity generated when falling water turns turbines, changing potential energy into electrical energy",
    "The Grand Ethiopian Renaissance Dam on the Abbay river generates electricity.",
  ],
];

const energyGens: Generator[] = [
  gen("work", (r) => {
    const F = r.int(2, 30) * 5;
    const d = r.int(2, 20);
    const theta = r.pick([0, 30, 45, 60]);
    if (theta === 0) {
      const W = F * d;
      return numItem({
        q: `A horizontal force of ${F} N pushes a box ${d} m along a floor in the direction of the force. How much work does the force do?`,
        ans: W,
        unit: "J",
        wrong: [F / d, (F * d) / 2, F + d],
        why: `W = Fd = ${F} × ${d} = ${num(W)} J.`,
      });
    }
    const W = F * d * Math.cos(theta * DEG);
    return numItem({
      q: `A rope pulls a cart ${d} m along level ground with a force of ${F} N at ${theta}° above the horizontal. How much work does the rope's force do?`,
      ans: W,
      unit: "J",
      wrong: [F * d * Math.sin(theta * DEG), F * d, (F * d) / 2],
      why: `Only the horizontal component does work: W = Fd cos θ = ${F} × ${d} × cos ${theta}° = ${num(W)} J.`,
    });
  }),
  gen("kinetic-energy", (r) => {
    const objects = [
      ["a 0.15 kg ball", 0.15, 10, 40],
      ["a 60 kg runner", 60, 3, 10],
      ["a 1,000 kg car", 1000, 5, 30],
      ["a cyclist and bicycle with a total mass of 80 kg", 80, 4, 12],
    ] as const;
    const [label, m, lo, hi] = r.pick(objects);
    const v = r.int(lo, hi);
    const KE = 0.5 * m * v * v;
    return numItem({
      q: `What is the kinetic energy of ${label} moving at ${v} m/s?`,
      ans: KE,
      unit: "J",
      wrong: [m * v * v, 0.5 * m * v, m * v],
      why: `KE = ½mv² = ½ × ${num(m)} × ${v}² = ${num(KE)} J.`,
    });
  }),
  gen("potential-energy", (r) => {
    const m = r.pick([0.5, 2, 5, 10, 25, 50, 60]);
    const h = r.int(2, 30);
    const PE = m * G * h;
    return numItem({
      q: `How much gravitational potential energy does a ${num(m)} kg object gain when it is lifted ${h} m? ${G_NOTE}`,
      ans: PE,
      unit: "J",
      wrong: [m * h, 0.5 * m * G * h, (m * G) / h, m * 10 * h],
      why: `PE = mgh = ${num(m)} × 9.8 × ${h} = ${num(PE)} J.`,
    });
  }),
  gen("energy-to-speed", (r) => {
    const h = r.int(1, 25) * 2;
    const v = Math.sqrt(2 * G * h);
    return numItem({
      q: `A cart starts from rest at the top of a frictionless slope ${h} m high. What is its speed at the bottom? ${G_NOTE}`,
      ans: v,
      unit: "m/s",
      wrong: [2 * G * h, Math.sqrt(G * h), G * h, Math.sqrt(2 * h)],
      why: `Potential energy becomes kinetic energy: mgh = ½mv², so v = √(2gh) = √(2 × 9.8 × ${h}) = ${num(v)} m/s.`,
    });
  }),
  gen("power-climb", (r) => {
    const m = r.int(45, 80);
    const h = r.int(3, 12);
    const t = r.int(4, 15);
    const P = (m * G * h) / t;
    return numItem({
      q: `A ${m} kg student runs up stairs with a vertical height of ${h} m in ${t} s. What average power does the student develop? ${G_NOTE}`,
      ans: P,
      unit: "W",
      wrong: [m * G * h, (m * h) / t, m * G * h * t],
      why: `P = mgh ÷ t = (${m} × 9.8 × ${h}) ÷ ${t} = ${num(P)} W.`,
    });
  }),
  gen("power-force-speed", (r) => {
    const F = r.int(5, 40) * 100;
    const v = r.int(5, 30);
    const P = F * v;
    return numItem({
      q: `A car's engine supplies a driving force of ${num(F)} N while the car moves at a steady ${v} m/s. What power is delivered?`,
      ans: P,
      unit: "W",
      wrong: [F / v, v / F, (F * v) / 2],
      why: `P = Fv = ${num(F)} × ${v} = ${num(P)} W.`,
    });
  }),
  gen("efficiency", (r) => {
    const input = r.int(4, 40) * 50;
    const eff = r.pick([20, 25, 30, 40, 60, 75, 80, 90]);
    const useful = (input * eff) / 100;
    return numItem({
      q: `An electric motor uses ${num(input)} J of electrical energy and does ${exact(useful)} J of useful work. What is its efficiency?`,
      ans: eff,
      format: (x) => `${num(x)}%`,
      wrong: [(input / useful) * 100, 100 - eff, useful / input],
      why: `Efficiency = useful output ÷ input × 100 = ${exact(useful)} ÷ ${num(input)} × 100 = ${eff}%.`,
    });
  }),
  gen("work-energy-theorem", (r) => {
    const m = r.int(5, 20) * 100;
    const u = r.int(1, 10) * 2;
    const v = u + r.int(1, 8) * 2;
    const W = 0.5 * m * (v * v - u * u);
    return numItem({
      q: `How much work must be done to speed up a ${num(m)} kg car from ${u} m/s to ${v} m/s?`,
      ans: W,
      unit: "J",
      wrong: [0.5 * m * (v - u) ** 2, 0.5 * m * v * v, m * (v - u), m * (v * v - u * u)],
      why: `W = ΔKE = ½m(v² − u²) = ½ × ${num(m)} × (${v}² − ${u}²) = ${num(W)} J.`,
    });
  }),
  gen("spring-energy", (r) => {
    const k = r.int(1, 20) * 50;
    const x = r.pick([0.02, 0.05, 0.1, 0.15, 0.2, 0.25]);
    const E = 0.5 * k * x * x;
    return numItem({
      q: `A spring with a spring constant of ${num(k)} N/m is stretched by ${num(x)} m. How much elastic potential energy does it store?`,
      ans: E,
      unit: "J",
      wrong: [k * x * x, 0.5 * k * x, k * x],
      why: `E = ½kx² = ½ × ${num(k)} × ${num(x)}² = ${num(E)} J.`,
    });
  }),
  gen("kwh", (r) => {
    if (r.next() < 0.5) {
      const kwh = r.int(1, 40) / 2;
      const J = kwh * 3.6e6;
      return numItem({
        q: `How many joules are there in ${num(kwh)} kWh?`,
        ans: J,
        unit: "J",
        format: (x) => sci(x, 3),
        wrong: [kwh * 1000, kwh * 3600, kwh * 60000],
        why: `1 kWh = 1000 W × 3600 s = 3.6 × 10⁶ J, so ${num(kwh)} kWh = ${sci(J)} J.`,
      });
    }
    const P = r.pick([500, 750, 1000, 1200, 1500, 2000, 2500]);
    const mins = r.pick([2, 3, 4, 5, 10, 15, 30]);
    const E = P * mins * 60;
    return numItem({
      q: `An electric kettle rated ${num(P)} W runs for ${mins} minutes. How much energy does it use, in joules?`,
      ans: E,
      unit: "J",
      wrong: [P * mins, P / (mins * 60), (P * mins) / 60],
      why: `E = Pt = ${num(P)} W × ${mins * 60} s = ${num(E)} J.`,
    });
  }),
];

/* ───────────────────────── ch-5 Rotational Motion ───────────────────────── */

const rotationFacts: FactRow[] = [
  ["angular displacement", "the angle through which a body rotates, measured in radians"],
  ["angular velocity", "the rate of change of angular displacement, measured in rad/s"],
  ["angular acceleration", "the rate of change of angular velocity, measured in rad/s²"],
  [
    "torque",
    "the turning effect of a force, equal to the force times its perpendicular distance from the axis",
    "A long spanner makes it easier to loosen a tight wheel nut.",
  ],
  [
    "moment of inertia",
    "a body's resistance to changes in its rotation, which depends on its mass and how far that mass is from the axis",
  ],
  ["angular momentum", "the product of a body's moment of inertia and its angular velocity"],
  [
    "the conservation of angular momentum",
    "without an external torque, the total angular momentum of a spinning system stays constant",
    "A figure skater spins faster after pulling her arms in.",
  ],
  [
    "centripetal acceleration",
    "the acceleration of an object in circular motion, directed towards the centre of the circle",
  ],
  [
    "centripetal force",
    "the net inward force needed to keep an object moving in a circle",
    "The tension in a string keeps a whirled stone moving in a circle.",
  ],
  [
    "the radian",
    "the angle at the centre of a circle subtended by an arc equal in length to the radius",
  ],
  [
    "a rigid body",
    "an object whose shape does not change, so all its parts keep the same distances apart",
  ],
  [
    "rotational equilibrium",
    "the state of a body when the net torque on it is zero, so its rotation does not change",
    "A see-saw stays level when the children on each side balance their turning effects.",
  ],
  [
    "the centre of mass",
    "the point at which the whole mass of a body can be treated as concentrated",
  ],
  ["rotational kinetic energy", "the energy of a spinning body, equal to ½Iω²"],
  ["the period of rotation", "the time taken for one complete revolution"],
  [
    "the principle of moments",
    "for a body in balance, the sum of clockwise moments about a point equals the sum of anticlockwise moments",
  ],
];

const SHAPES = [
  ["solid disc", "½MR²", 0.5, "radius", "½"],
  ["thin ring (hoop)", "MR²", 1, "radius", "1"],
  ["solid sphere", "⅖MR²", 0.4, "radius", "2/5"],
  ["thin rod rotating about its centre", "ML²/12", 1 / 12, "length", "1/12"],
] as const;

const rotationGens: Generator[] = [
  gen("rpm", (r) => {
    const rpm = r.int(1, 30) * 30;
    const w = (2 * Math.PI * rpm) / 60;
    return numItem({
      q: `A wheel turns at ${rpm} revolutions per minute. What is its angular velocity in rad/s?`,
      ans: w,
      unit: "rad/s",
      wrong: [2 * Math.PI * rpm, rpm / 60, (Math.PI * rpm) / 60, rpm / (2 * Math.PI)],
      why: `ω = 2π × (revolutions per second) = 2π × ${rpm} ÷ 60 = ${num(w)} rad/s.`,
    });
  }),
  gen("linear-speed", (r) => {
    const w = r.int(2, 30);
    const radius = r.pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1.2]);
    const v = w * radius;
    return numItem({
      q: `A point on a wheel is ${num(radius)} m from the axle. The wheel spins at ${w} rad/s. What is the point's linear speed?`,
      ans: v,
      unit: "m/s",
      wrong: [w / radius, radius / w, w * radius * radius, 2 * Math.PI * w * radius],
      why: `v = ωr = ${w} × ${num(radius)} = ${num(v)} m/s.`,
    });
  }),
  gen("centripetal-acceleration", (r) => {
    const v = r.int(2, 30);
    const radius = r.pick([2, 5, 10, 20, 25, 50, 100]);
    const a = (v * v) / radius;
    return numItem({
      q: `A car moves at a constant ${v} m/s around a circular track of radius ${radius} m. What is its centripetal acceleration?`,
      ans: a,
      unit: "m/s²",
      wrong: [v / radius, v * v * radius, (2 * v) / radius, (v * v) / (2 * radius)],
      why: `a = v² ÷ r = ${v}² ÷ ${radius} = ${num(a)} m/s², directed towards the centre.`,
    });
  }),
  gen("centripetal-force", (r) => {
    const m = r.pick([0.2, 0.5, 2, 60, 800, 1000, 1500]);
    const v = r.int(2, 25);
    const radius = r.pick([0.5, 1, 2, 10, 20, 50, 100]);
    const F = (m * v * v) / radius;
    return numItem({
      q: `What centripetal force keeps a ${num(m)} kg object moving at ${v} m/s in a circle of radius ${num(radius)} m?`,
      ans: F,
      unit: "N",
      wrong: [(m * v) / radius, m * v * v, (m * v * v) / (2 * radius), m * v * v * radius],
      why: `F = mv² ÷ r = ${num(m)} × ${v}² ÷ ${num(radius)} = ${num(F)} N.`,
    });
  }),
  gen("torque", (r) => {
    const F = r.int(2, 40) * 5;
    const d = r.pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5]);
    const theta = r.pick([90, 90, 30, 60]);
    const tau = F * d * Math.sin(theta * DEG);
    return numItem({
      q:
        theta === 90
          ? `A force of ${F} N is applied at the end of a spanner ${num(d)} m long, at right angles to it. What torque does it produce?`
          : `A force of ${F} N is applied at the end of a spanner ${num(d)} m long, at ${theta}° to the spanner. What torque does it produce?`,
      ans: tau,
      unit: "N·m",
      wrong: pos([
        F / d,
        ...(theta === 90 ? [] : [F * d * Math.cos(theta * DEG)]),
        F + d,
        theta === 90 ? (F * d) / 2 : F * d,
      ]),
      why: `τ = rF sin θ = ${num(d)} × ${F} × sin ${theta}° = ${num(tau)} N·m.`,
    });
  }),
  gen("moment-of-inertia", (r) => {
    const [name, formula, k, dim, kText] = r.pick(SHAPES);
    const M = r.int(1, 10);
    const R = r.pick([0.1, 0.2, 0.3, 0.4, 0.5, 1, 1.5, 2]);
    const I = k * M * R * R;
    const others = SHAPES.filter(([n]) => n !== name).map(([, , kk]) => kk * M * R * R);
    return numItem({
      q: `What is the moment of inertia of a ${name} of mass ${M} kg and ${dim} ${num(R)} m${dim === "radius" ? " about its central axis" : ""}?`,
      ans: I,
      unit: "kg·m²",
      wrong: [...others, M * R],
      why: `For a ${name}, I = ${formula} = ${kText} × ${M} × ${num(R)}² = ${num(I)} kg·m².`,
    });
  }),
  gen("rotational-ke", (r) => {
    const I = r.pick([0.2, 0.5, 1, 2, 4, 5]);
    const w = r.int(2, 20);
    const E = 0.5 * I * w * w;
    return numItem({
      q: `A flywheel with a moment of inertia of ${num(I)} kg·m² spins at ${w} rad/s. What is its rotational kinetic energy?`,
      ans: E,
      unit: "J",
      wrong: [I * w * w, 0.5 * I * w, I * w],
      why: `KE = ½Iω² = ½ × ${num(I)} × ${w}² = ${num(E)} J.`,
    });
  }),
  gen("angular-momentum-conservation", (r) => {
    const I1 = r.pick([3, 4, 5, 6]);
    const I2 = r.pick([1, 1.2, 1.5, 2]);
    const w1 = r.pick([1, 1.5, 2, 2.5, 3]);
    const w2 = (I1 * w1) / I2;
    return numItem({
      q: `A skater spins at ${num(w1)} revolutions per second with a moment of inertia of ${I1} kg·m². She pulls her arms in, reducing it to ${num(I2)} kg·m². What is her new rate of spin?`,
      ans: w2,
      unit: "rev/s",
      wrong: [(I2 * w1) / I1, w1, w1 * (I1 - I2)],
      why: `Angular momentum is conserved: I₁ω₁ = I₂ω₂, so ω₂ = ${I1} × ${num(w1)} ÷ ${num(I2)} = ${num(w2)} rev/s.`,
    });
  }),
  gen("angular-kinematics", (r) => {
    const w0 = r.int(0, 10);
    const alpha = r.pick([0.5, 1, 2, 3, 4]);
    const t = r.int(2, 10);
    if (r.next() < 0.5) {
      const w = w0 + alpha * t;
      return numItem({
        q: `A wheel spinning at ${w0} rad/s has a constant angular acceleration of ${num(alpha)} rad/s². What is its angular velocity after ${t} s?`,
        ans: w,
        unit: "rad/s",
        wrong: pos([w0 + alpha, alpha * t, w0 * alpha * t, w0 + 0.5 * alpha * t * t]),
        why: `ω = ω₀ + αt = ${w0} + ${num(alpha)} × ${t} = ${num(w)} rad/s.`,
      });
    }
    const theta = w0 * t + 0.5 * alpha * t * t;
    return numItem({
      q: `A wheel starts at ${w0} rad/s and speeds up with a constant angular acceleration of ${num(alpha)} rad/s². Through what angle does it turn in ${t} s?`,
      ans: theta,
      unit: "rad",
      wrong: pos([w0 * t + alpha * t * t, w0 * t, 0.5 * alpha * t * t + w0]),
      why: `θ = ω₀t + ½αt² = ${w0} × ${t} + ½ × ${num(alpha)} × ${t}² = ${num(theta)} rad.`,
    });
  }),
  gen("rim-speed", (r) => {
    const radius = r.pick([0.2, 0.3, 0.35, 0.5, 0.6]);
    const T = r.pick([0.25, 0.5, 1, 2]);
    const v = (2 * Math.PI * radius) / T;
    return numItem({
      q: `A point on the rim of a wheel of radius ${num(radius)} m completes one revolution every ${num(T)} s. What is its speed?`,
      ans: v,
      unit: "m/s",
      wrong: [radius / T, 2 * Math.PI * radius * T, (Math.PI * radius) / T],
      why: `v = circumference ÷ period = 2πr ÷ T = 2π × ${num(radius)} ÷ ${num(T)} = ${num(v)} m/s.`,
    });
  }),
  gen("balance", (r) => {
    const W1 = r.int(2, 12) * 5;
    const d1 = r.pick([0.1, 0.15, 0.2, 0.25, 0.3]);
    const W2 = r.int(2, 12) * 5;
    const d2 = (W1 * d1) / W2;
    if (d2 > 0.5 || W1 === W2) return null;
    return numItem({
      q: `On a metre rule balanced at its centre, a ${W1} N weight hangs ${num(d1)} m to the left of the pivot. How far to the right of the pivot must a ${W2} N weight hang to balance it?`,
      ans: d2,
      unit: "m",
      wrong: [(W2 * d1) / W1, (W1 * W2) / d1 / 100, d1],
      why: `Principle of moments: ${W1} × ${num(d1)} = ${W2} × d, so d = ${num(d2)} m.`,
    });
  }),
];

/* ───────────────────────── ch-6 Gravitation ───────────────────────── */

const gravitationFacts: FactRow[] = [
  [
    "Newton's law of universal gravitation",
    "every two masses attract each other with a force proportional to the product of their masses and inversely proportional to the square of the distance between them",
  ],
  [
    "the gravitational constant G",
    "the constant 6.67 × 10⁻¹¹ N·m²/kg² in Newton's law of gravitation, first measured by Henry Cavendish",
  ],
  [
    "the acceleration due to gravity",
    "the acceleration of a freely falling body near the Earth's surface, about 9.8 m/s²",
  ],
  [
    "gravitational field strength",
    "the gravitational force per unit mass at a point in a gravitational field",
  ],
  [
    "escape velocity",
    "the minimum launch speed an object needs to leave a planet's gravity completely, about 11.2 km/s for the Earth",
  ],
  ["orbital velocity", "the speed a satellite needs to stay in a circular orbit at a given height"],
  [
    "a geostationary satellite",
    "a satellite above the equator that orbits once every 24 hours, so it stays above the same point on the Earth",
    "A home satellite dish can stay pointed at one fixed spot in the sky.",
  ],
  ["Kepler's first law", "each planet moves in an elliptical orbit with the Sun at one focus"],
  [
    "Kepler's second law",
    "a line from the Sun to a planet sweeps out equal areas in equal times, so a planet moves fastest when closest to the Sun",
  ],
  [
    "Kepler's third law",
    "the square of a planet's orbital period is proportional to the cube of its average distance from the Sun",
  ],
  [
    "weightlessness",
    "the feeling of having no weight, experienced in orbit because a person and their spacecraft are falling freely together",
    "Astronauts float inside the International Space Station.",
  ],
  [
    "tides",
    "the regular rise and fall of sea level, caused mainly by the Moon's gravitational pull",
  ],
  [
    "an inverse-square law",
    "a relation in which a quantity falls off as 1/r², so doubling the distance gives one quarter of the value",
  ],
  [
    "a natural satellite",
    "a body that orbits a planet naturally, such as the Moon orbiting the Earth",
  ],
];

const gravitationGens: Generator[] = [
  gen("gravitation-force", (r) => {
    const m1 = r.pick([50, 60, 70, 100, 500, 1000, 2000]);
    const m2 = r.pick([40, 80, 200, 1000, 5000]);
    const d = r.pick([0.5, 1, 2, 3, 5, 10]);
    const F = (GRAV * m1 * m2) / (d * d);
    return numItem({
      q: `Two masses of ${num(m1)} kg and ${num(m2)} kg are ${num(d)} m apart, centre to centre. What is the gravitational force between them? (G = 6.67 × 10⁻¹¹ N·m²/kg²)`,
      ans: F,
      unit: "N",
      format: (x) => sci(x, 3),
      wrong: [(GRAV * m1 * m2) / d, GRAV * m1 * m2 * d * d, (GRAV * (m1 + m2)) / (d * d)],
      why: `F = Gm₁m₂ ÷ r² = 6.67 × 10⁻¹¹ × ${num(m1)} × ${num(m2)} ÷ ${num(d)}² = ${sci(F)} N.`,
    });
  }),
  gen("gravity-ratio", (r) => {
    const a = r.pick([1, 2, 3, 4]);
    const b = r.pick([1, 1, 2, 3]);
    const k = r.pick([2, 3, 4, 0.5]);
    const n = a * b;
    const massText =
      a > 1 && b > 1
        ? `one mass is multiplied by ${a}, the other by ${b},`
        : a > 1
          ? `one of the masses is multiplied by ${a}`
          : b > 1
            ? `one of the masses is multiplied by ${b}`
            : "";
    const distText =
      k === 0.5
        ? "the distance between them is halved"
        : `the distance between them is multiplied by ${k}`;
    const ans = k === 0.5 ? ratioText(n * 4, 1) : ratioText(n, k * k);
    const w =
      k === 0.5
        ? [ratioText(n * 2, 1), ratioText(n, 4), ratioText(n, 2)]
        : [ratioText(n, k), ratioText(n * k * k, 1), ratioText(n * k, 1), ratioText(n, k * k * k)];
    return textItem(
      `Two objects attract each other with a gravitational force F. If ${massText ? `${massText} and ` : ""}${distText}, what is the new force?`,
      ans,
      w,
      `F ∝ m₁m₂ ÷ r², so the force is multiplied by ${n} ÷ ${k === 0.5 ? "(½)²" : `${k}²`}, giving ${ans}.`,
    );
  }),
  gen("g-height", (r) => {
    const hkm = r.int(1, 24) * 400;
    const R = 6400;
    const g2 = G * (R / (R + hkm)) ** 2;
    return numItem({
      q: `Taking the Earth's radius as 6,400 km and g at the surface as 9.8 m/s², what is the acceleration due to gravity ${num(hkm)} km above the surface?`,
      ans: g2,
      unit: "m/s²",
      wrong: [G * (R / (R + hkm)), G * (hkm / R) ** 2, G - (G * hkm) / R],
      why: `g ∝ 1/r², so g' = g × (R ÷ (R + h))² = 9.8 × (6,400 ÷ ${num(R + hkm)})² = ${num(g2)} m/s².`,
    });
  }),
  gen("planet-g", (r) => {
    const Mk = r.pick([0.1, 0.5, 2, 3, 4, 8, 10, 16]);
    const Rk = r.pick([0.5, 2, 3, 4]);
    const gp = (G * Mk) / (Rk * Rk);
    return numItem({
      q: `A planet has ${num(Mk)} times the Earth's mass and ${num(Rk)} times the Earth's radius. What is the acceleration due to gravity on its surface? (g on Earth = 9.8 m/s²)`,
      ans: gp,
      unit: "m/s²",
      wrong: [(G * Mk) / Rk, G * Mk * Rk * Rk, (G * Rk * Rk) / Mk],
      why: `g = GM ÷ R², so g' = 9.8 × ${num(Mk)} ÷ ${num(Rk)}² = ${num(gp)} m/s².`,
    });
  }),
  gen("planet-weight", (r) => {
    const places = [
      ["the Moon", 1.6],
      ["Mars", 3.7],
      ["Venus", 8.9],
      ["Jupiter", 24.8],
      ["Mercury", 3.7],
    ] as const;
    const [place, gp] = r.pick(places);
    const m = r.int(40, 100);
    const W = m * gp;
    return numItem({
      q: `What is the weight of a ${m} kg astronaut on ${place}, where g = ${num(gp)} m/s²?`,
      ans: W,
      unit: "N",
      wrong: [m, m * G, m / gp],
      why: `W = mg = ${m} × ${num(gp)} = ${num(W)} N. The mass is still ${m} kg.`,
    });
  }),
  gen("orbital-speed", (r) => {
    const hkm = r.int(2, 40) * 100;
    const ME = 5.97e24;
    const RE = 6.37e6;
    const rr = RE + hkm * 1000;
    const v = Math.sqrt((GRAV * ME) / rr);
    return numItem({
      q: `A satellite orbits ${num(hkm)} km above the Earth's surface. What orbital speed does it need? (G = 6.67 × 10⁻¹¹ N·m²/kg², Earth's mass = 5.97 × 10²⁴ kg, Earth's radius = 6.37 × 10⁶ m)`,
      ans: v,
      unit: "m/s",
      wrong: [
        Math.sqrt((2 * GRAV * ME) / rr),
        Math.sqrt((GRAV * ME) / (hkm * 1000)),
        Math.sqrt((GRAV * ME) / RE) * 1.2,
      ],
      why: `Gravity provides the centripetal force: v = √(GM ÷ r), with r = 6.37 × 10⁶ + ${num(hkm * 1000)} = ${sci(rr)} m, so v = ${num(v)} m/s.`,
    });
  }),
  gen("escape-velocity", (r) => {
    const M = (r.int(10, 90) / 10) * 10 ** r.pick([23, 24]);
    const R = (r.int(15, 70) / 10) * 1e6;
    const v = Math.sqrt((2 * GRAV * M) / R);
    return numItem({
      q: `A planet has a mass of ${sci(M, 2)} kg and a radius of ${sci(R, 2)} m. What is its escape velocity? (G = 6.67 × 10⁻¹¹ N·m²/kg²)`,
      ans: v,
      unit: "m/s",
      wrong: [Math.sqrt((GRAV * M) / R), (2 * GRAV * M) / R, Math.sqrt((2 * GRAV * M) / (R * R))],
      why: `v = √(2GM ÷ R) = √(2 × 6.67 × 10⁻¹¹ × ${sci(M, 2)} ÷ ${sci(R, 2)}) = ${num(v)} m/s.`,
    });
  }),
  gen("kepler-third", (r) => {
    if (r.next() < 0.5) {
      const k = r.pick([4, 9, 16, 25]);
      const T = k ** 1.5;
      const times = (x: number) => `${num(x)} times longer`;
      return textItem(
        `If a satellite's orbital radius is made ${k} times larger, how does its orbital period change?`,
        times(T),
        [times(k), times(k * k), times(Math.sqrt(k))],
        `Kepler's third law: T² ∝ r³, so T ∝ r^(3/2). ${k}^(3/2) = ${num(T)}.`,
      );
    }
    const T = r.pick([8, 27, 64]);
    const k = T ** (2 / 3);
    const times = (x: number) => `${num(Math.round(x * 1000) / 1000)} times larger`;
    return textItem(
      `A satellite's orbital period becomes ${T} times longer. By what factor has its orbital radius changed?`,
      times(k),
      [times(T), times(T * T), times(Math.sqrt(T))],
      `T² ∝ r³, so r ∝ T^(2/3). ${T}^(2/3) = ${num(Math.round(k))}.`,
    );
  }),
];

/* ───────────────────────── ch-7 Waves & Oscillations ───────────────────────── */

const wavesFacts: FactRow[] = [
  [
    "a transverse wave",
    "a wave in which the particles vibrate at right angles to the direction the wave travels",
    "A wave sent along a stretched rope by moving one end up and down.",
  ],
  [
    "a longitudinal wave",
    "a wave in which the particles vibrate along the direction the wave travels, forming compressions and rarefactions",
    "Sound travelling through air.",
  ],
  ["amplitude", "the maximum displacement of a vibrating particle from its rest position"],
  [
    "wavelength",
    "the distance between two neighbouring crests, or two neighbouring compressions, of a wave",
  ],
  ["frequency", "the number of complete oscillations per second, measured in hertz"],
  ["the period", "the time taken for one complete oscillation"],
  [
    "simple harmonic motion",
    "oscillation in which the acceleration is proportional to the displacement and always directed towards the rest position",
    "A mass bouncing gently up and down on a spring.",
  ],
  [
    "resonance",
    "a large increase in amplitude when a system is driven at its own natural frequency",
    "A glass shatters when a singer holds exactly the right note.",
  ],
  [
    "damping",
    "the gradual loss of an oscillation's energy, which makes its amplitude decrease",
    "A car's shock absorbers stop the body bouncing soon after it goes over a bump.",
  ],
  [
    "the Doppler effect",
    "the change in the observed frequency when a wave source and an observer move relative to each other",
    "A siren sounds higher-pitched as an ambulance approaches and lower as it moves away.",
  ],
  [
    "interference",
    "the combining of two overlapping waves, giving larger (constructive) or smaller (destructive) amplitudes",
  ],
  [
    "diffraction",
    "the spreading of a wave as it passes through a gap or around an obstacle",
    "You can hear people talking in the next room through an open door.",
  ],
  [
    "a standing wave",
    "a wave pattern with fixed nodes and antinodes, formed when two identical waves travel in opposite directions",
    "A guitar string vibrates in a fixed pattern after it is plucked.",
  ],
  ["a node", "a point on a standing wave where the displacement is always zero"],
  ["an echo", "a reflected sound heard separately from the original sound"],
  ["pitch", "how high or low a sound seems, which depends mainly on its frequency"],
  ["loudness", "how strong a sound seems, which depends mainly on its amplitude"],
  [
    "ultrasound",
    "sound with frequencies above about 20,000 Hz, too high for humans to hear",
    "Doctors use it to see an unborn baby inside the womb.",
  ],
];

const wavesGens: Generator[] = [
  gen("wave-equation", (r) => {
    const f = r.pick([2, 5, 10, 20, 50, 100, 250, 440, 500]);
    const lambda = r.pick([0.2, 0.5, 0.68, 0.75, 1.2, 1.5, 2, 3.4]);
    const v = f * lambda;
    const mode = r.int(0, 2);
    if (mode === 0) {
      return numItem({
        q: `A wave has a frequency of ${f} Hz and a wavelength of ${num(lambda)} m. What is its speed?`,
        ans: v,
        unit: "m/s",
        wrong: [f / lambda, lambda / f, f + lambda],
        why: `v = fλ = ${f} × ${num(lambda)} = ${num(v)} m/s.`,
      });
    }
    if (mode === 1) {
      return numItem({
        q: `A wave travels at ${exact(v)} m/s with a frequency of ${f} Hz. What is its wavelength?`,
        ans: lambda,
        unit: "m",
        wrong: [v * f, f / v, v - f],
        why: `λ = v ÷ f = ${exact(v)} ÷ ${f} = ${num(lambda)} m.`,
      });
    }
    return numItem({
      q: `A wave travels at ${exact(v)} m/s with a wavelength of ${num(lambda)} m. What is its frequency?`,
      ans: f,
      unit: "Hz",
      wrong: [v * lambda, lambda / v, v - lambda],
      why: `f = v ÷ λ = ${exact(v)} ÷ ${num(lambda)} = ${f} Hz.`,
    });
  }),
  gen("period-frequency", (r) => {
    const n = r.int(2, 30) * 5;
    const t = r.int(2, 30) * 2;
    const f = n / t;
    if (r.next() < 0.5) {
      return numItem({
        q: `A pendulum makes ${n} complete oscillations in ${t} s. What is its frequency?`,
        ans: f,
        unit: "Hz",
        wrong: [t / n, n * t, 1 / n],
        why: `f = oscillations ÷ time = ${n} ÷ ${t} = ${num(f)} Hz.`,
      });
    }
    return numItem({
      q: `A pendulum makes ${n} complete oscillations in ${t} s. What is its period?`,
      ans: t / n,
      unit: "s",
      wrong: [n / t, n * t, t],
      why: `T = time ÷ oscillations = ${t} ÷ ${n} = ${num(t / n)} s.`,
    });
  }),
  gen("pendulum", (r) => {
    if (r.next() < 0.6) {
      const L = r.pick([0.25, 0.4, 0.5, 0.8, 1, 1.2, 1.5, 2, 2.5]);
      const T = 2 * Math.PI * Math.sqrt(L / G);
      return numItem({
        q: `What is the period of a simple pendulum ${num(L)} m long? ${G_NOTE}`,
        ans: T,
        unit: "s",
        wrong: [2 * Math.PI * (L / G), Math.sqrt(L / G), 2 * Math.PI * Math.sqrt(G / L)],
        why: `T = 2π√(L ÷ g) = 2π√(${num(L)} ÷ 9.8) = ${num(T)} s. The mass of the bob does not matter.`,
      });
    }
    const T = r.pick([1, 1.5, 2, 2.5, 3]);
    const L = G * (T / (2 * Math.PI)) ** 2;
    return numItem({
      q: `How long must a simple pendulum be to have a period of ${num(T)} s? ${G_NOTE}`,
      ans: L,
      unit: "m",
      wrong: [G * (T / (2 * Math.PI)), (G * T) / (2 * Math.PI), G * T * T],
      why: `T = 2π√(L ÷ g), so L = g(T ÷ 2π)² = 9.8 × (${num(T)} ÷ 2π)² = ${num(L)} m.`,
    });
  }),
  gen("mass-spring", (r) => {
    const m = r.pick([0.1, 0.2, 0.25, 0.5, 1, 2]);
    const k = r.int(1, 20) * 20;
    const T = 2 * Math.PI * Math.sqrt(m / k);
    return numItem({
      q: `A ${num(m)} kg mass oscillates on a spring with spring constant ${k} N/m. What is the period of oscillation?`,
      ans: T,
      unit: "s",
      wrong: [2 * Math.PI * Math.sqrt(k / m), 2 * Math.PI * (m / k), Math.sqrt(m / k)],
      why: `T = 2π√(m ÷ k) = 2π√(${num(m)} ÷ ${k}) = ${num(T)} s.`,
    });
  }),
  gen("hooke", (r) => {
    const F = r.int(1, 20) * 5;
    const xcm = r.pick([1, 2, 2.5, 4, 5, 8, 10]);
    const k = F / (xcm / 100);
    return numItem({
      q: `A spring stretches by ${num(xcm)} cm when a ${F} N load hangs from it. What is the spring constant?`,
      ans: k,
      unit: "N/m",
      wrong: [F / xcm, F * (xcm / 100), xcm / 100 / F],
      why: `k = F ÷ x = ${F} ÷ ${num(xcm / 100)} m = ${num(k)} N/m. Remember to change cm to m.`,
    });
  }),
  gen("echo", (r) => {
    const t = r.pick([0.4, 0.5, 0.8, 1, 1.2, 1.5, 2, 3]);
    const v = r.pick([330, 340, 343]);
    const d = (v * t) / 2;
    return numItem({
      q: `A student claps and hears the echo from a cliff ${num(t)} s later. If sound travels at ${v} m/s, how far away is the cliff?`,
      ans: d,
      unit: "m",
      wrong: [v * t, v / t, (v * t) / 4],
      why: `The sound travels to the cliff and back, so d = vt ÷ 2 = ${v} × ${num(t)} ÷ 2 = ${num(d)} m.`,
    });
  }),
  gen("string-harmonics", (r) => {
    const L = r.pick([0.4, 0.5, 0.6, 0.65, 0.8, 1]);
    const v = r.int(8, 40) * 10;
    const n = r.pick([1, 1, 2, 3]);
    const f = (n * v) / (2 * L);
    return numItem({
      q: `A string ${num(L)} m long, fixed at both ends, carries waves at ${v} m/s. What is the frequency of its ${n === 1 ? "fundamental (first harmonic)" : n === 2 ? "second harmonic" : "third harmonic"}?`,
      ans: f,
      unit: "Hz",
      wrong: [(n * v) / L, (n * v) / (4 * L), v / (2 * L) === f ? (2 * v) / L : v / (2 * L)],
      why: `fₙ = nv ÷ 2L = ${n} × ${v} ÷ (2 × ${num(L)}) = ${num(f)} Hz.`,
    });
  }),
  gen("pipe", (r) => {
    const L = r.pick([0.17, 0.25, 0.34, 0.5, 0.68, 0.85]);
    const v = 340;
    const closed = r.next() < 0.5;
    const f = closed ? v / (4 * L) : v / (2 * L);
    return numItem({
      q: `What is the fundamental frequency of a pipe ${num(L)} m long that is ${closed ? "closed at one end" : "open at both ends"}? (Speed of sound = 340 m/s)`,
      ans: f,
      unit: "Hz",
      wrong: [closed ? v / (2 * L) : v / (4 * L), v / L, v * L],
      why: closed
        ? `A pipe closed at one end has a quarter wavelength in it: f = v ÷ 4L = 340 ÷ (4 × ${num(L)}) = ${num(f)} Hz.`
        : `A pipe open at both ends holds half a wavelength: f = v ÷ 2L = 340 ÷ (2 × ${num(L)}) = ${num(f)} Hz.`,
    });
  }),
  gen("shm-max-speed", (r) => {
    const A = r.pick([0.02, 0.05, 0.1, 0.15, 0.2]);
    const f = r.pick([0.5, 1, 2, 2.5, 4, 5]);
    const w = 2 * Math.PI * f;
    const v = A * w;
    return numItem({
      q: `An object moves in simple harmonic motion with amplitude ${num(A)} m and frequency ${num(f)} Hz. What is its maximum speed?`,
      ans: v,
      unit: "m/s",
      wrong: [A * f, A * w * w, 2 * Math.PI * A],
      why: `v_max = Aω = A × 2πf = ${num(A)} × 2π × ${num(f)} = ${num(v)} m/s.`,
    });
  }),
  gen("doppler", (r) => {
    const f = r.pick([400, 500, 600, 700, 800, 1000]);
    const vs = r.pick([10, 15, 20, 25, 30, 34]);
    const v = 340;
    const approach = r.next() < 0.6;
    const heard = approach ? (f * v) / (v - vs) : (f * v) / (v + vs);
    return numItem({
      q: `An ambulance siren has a frequency of ${f} Hz. The ambulance moves at ${vs} m/s ${approach ? "towards" : "away from"} a person standing still. What frequency does the person hear? (Speed of sound = 340 m/s)`,
      ans: heard,
      unit: "Hz",
      wrong: [approach ? (f * v) / (v + vs) : (f * v) / (v - vs), f, approach ? f + vs : f - vs],
      why: `For a moving source, f' = f × v ÷ (v ${approach ? "−" : "+"} vₛ) = ${f} × 340 ÷ ${v + (approach ? -vs : vs)} = ${num(heard)} Hz.`,
    });
  }),
  gen("radio-wavelength", (r) => {
    const mhz = r.int(880, 1079) / 10;
    const lambda = 3e8 / (mhz * 1e6);
    return numItem({
      q: `An FM radio station broadcasts at ${exact(mhz)} MHz. What is the wavelength of its waves? (c = 3.0 × 10⁸ m/s)`,
      ans: lambda,
      unit: "m",
      wrong: [3e8 / mhz, (mhz * 1e6) / 3e8, lambda * 10],
      why: `λ = c ÷ f = 3.0 × 10⁸ ÷ (${exact(mhz)} × 10⁶) = ${num(lambda)} m.`,
    });
  }),
];

/* ───────────────────────── ch-8 Heat & Thermodynamics ───────────────────────── */

const heatFacts: FactRow[] = [
  ["temperature", "a measure of the average kinetic energy of the particles in a substance"],
  [
    "heat",
    "energy transferred from a hotter body to a colder one because of their difference in temperature",
  ],
  [
    "specific heat capacity",
    "the energy needed to raise the temperature of 1 kg of a substance by 1 K (or 1 °C)",
  ],
  [
    "latent heat",
    "the energy absorbed or released during a change of state without any change in temperature",
    "Melting ice stays at 0 °C while it absorbs heat until it has all melted.",
  ],
  [
    "thermal expansion",
    "the increase in the size of a substance when its temperature rises",
    "Gaps are left between railway rails so they do not buckle on hot days.",
  ],
  [
    "conduction",
    "heat transfer through a material by collisions between neighbouring particles, without the material itself moving",
    "The metal handle of a pot on the stove becomes hot.",
  ],
  [
    "convection",
    "heat transfer by the movement of a fluid, as warmer fluid rises and cooler fluid sinks",
    "Hot water rises from the bottom of a heated pot while cooler water sinks.",
  ],
  [
    "thermal radiation",
    "heat transfer by electromagnetic waves, which needs no material medium",
    "You feel the warmth of the Sun on your skin even though space is a vacuum.",
  ],
  [
    "absolute zero",
    "the lowest possible temperature, 0 K or about −273 °C, at which particle motion is at a minimum",
  ],
  [
    "the zeroth law of thermodynamics",
    "if two bodies are each in thermal equilibrium with a third body, they are in thermal equilibrium with each other",
  ],
  [
    "the first law of thermodynamics",
    "the change in a system's internal energy equals the heat added to it minus the work it does",
  ],
  [
    "the second law of thermodynamics",
    "heat flows naturally from hot to cold, and no heat engine can turn all of its heat input into work",
  ],
  ["internal energy", "the total kinetic and potential energy of all the particles in a system"],
  ["an isothermal process", "a change that takes place at constant temperature"],
  [
    "an adiabatic process",
    "a change in which no heat enters or leaves the system",
    "Air in a bicycle pump warms up when it is compressed quickly.",
  ],
  ["an isobaric process", "a change that takes place at constant pressure"],
  ["an isochoric process", "a change that takes place at constant volume, so the gas does no work"],
  [
    "entropy",
    "a measure of the disorder of a system, which tends to increase in natural processes",
  ],
  [
    "a heat engine",
    "a device that turns some of the heat flowing from a hot source to a cold sink into work",
    "A car engine that burns petrol to drive the wheels.",
  ],
  [
    "thermal equilibrium",
    "the state of two bodies in contact at the same temperature, so no net heat flows between them",
  ],
];

const heatGens: Generator[] = [
  gen("temperature-conversion", (r) => {
    const mode = r.int(0, 2);
    if (mode === 0) {
      const C = r.int(-8, 20) * 5;
      const F = (9 * C) / 5 + 32;
      return numItem({
        q: `Convert ${num(C)} °C to degrees Fahrenheit.`,
        ans: F,
        unit: "°F",
        wrong: [(9 * C) / 5, (5 * C) / 9 + 32, ((C + 32) * 9) / 5, C + 32],
        why: `°F = (9/5) × °C + 32 = 1.8 × ${num(C)} + 32 = ${num(F)} °F.`,
      });
    }
    if (mode === 1) {
      const C = r.int(-8, 20) * 5;
      const F = (9 * C) / 5 + 32;
      return numItem({
        q: `Convert ${num(F)} °F to degrees Celsius.`,
        ans: C,
        unit: "°C",
        wrong: [(5 * F) / 9, (5 * (F + 32)) / 9, ((F - 32) * 9) / 5, F - 32],
        why: `°C = (°F − 32) × 5/9 = (${num(F)} − 32) × 5/9 = ${num(C)} °C.`,
      });
    }
    const C = r.int(-30, 40) * 5;
    const Kv = C + 273;
    return numItem({
      q: `Convert ${num(C)} °C to kelvin. (Use K = °C + 273.)`,
      ans: Kv,
      unit: "K",
      wrong: [C - 273, 273 - C, C + 373],
      why: `K = °C + 273 = ${num(C)} + 273 = ${num(Kv)} K.`,
    });
  }),
  gen("specific-heat", (r) => {
    const subs = [
      ["water", 4200],
      ["aluminium", 900],
      ["copper", 390],
      ["iron", 450],
    ] as const;
    const [name, c] = r.pick(subs);
    const m = r.pick([0.2, 0.5, 1, 1.5, 2, 2.5, 3, 4]);
    const T1 = r.int(1, 6) * 5;
    const dT = r.int(2, 14) * 5;
    const T2 = T1 + dT;
    const Q = m * c * dT;
    if (r.next() < 0.7) {
      return numItem({
        q: `How much heat is needed to warm ${num(m)} kg of ${name} from ${T1} °C to ${T2} °C? (Specific heat capacity of ${name} = ${num(c)} J/kg·°C)`,
        ans: Q,
        unit: "J",
        wrong: [m * c * T2, m * c * T1, c * dT, Q / 1000],
        why: `Q = mcΔT = ${num(m)} × ${num(c)} × (${T2} − ${T1}) = ${num(Q)} J.`,
      });
    }
    return numItem({
      q: `It takes ${num(Q)} J to raise the temperature of ${num(m)} kg of a metal by ${dT} °C. What is the metal's specific heat capacity?`,
      ans: c,
      unit: "J/kg·°C",
      wrong: [Q / dT, (Q * m) / dT, Q / (m * dT * 10)],
      why: `c = Q ÷ (mΔT) = ${num(Q)} ÷ (${num(m)} × ${dT}) = ${num(c)} J/kg·°C.`,
    });
  }),
  gen("latent-heat", (r) => {
    const melt = r.next() < 0.5;
    const m = r.pick([0.1, 0.2, 0.25, 0.5, 1, 1.5, 2]);
    const L = melt ? 3.34e5 : 2.26e6;
    const other = melt ? 2.26e6 : 3.34e5;
    const Q = m * L;
    return numItem({
      q: melt
        ? `How much heat is needed to melt ${num(m)} kg of ice at 0 °C? (Specific latent heat of fusion of ice = 3.34 × 10⁵ J/kg)`
        : `How much heat is needed to turn ${num(m)} kg of water at 100 °C into steam? (Specific latent heat of vaporisation of water = 2.26 × 10⁶ J/kg)`,
      ans: Q,
      unit: "J",
      format: (x) => sci(x, 3),
      wrong: [L / m, m * other, Q * 10],
      why: `Q = mL = ${num(m)} × ${sci(L)} = ${sci(Q)} J. The temperature does not change during a change of state.`,
    });
  }),
  gen("expansion", (r) => {
    const mats = [
      ["steel", 1.2e-5],
      ["aluminium", 2.4e-5],
      ["copper", 1.7e-5],
    ] as const;
    const [name, alpha] = r.pick(mats);
    const L = r.int(1, 20) * 5;
    const dT = r.int(2, 12) * 5;
    const dL = alpha * L * dT;
    const mm = dL * 1000;
    return numItem({
      q: `${cap(articleFor(name) ?? "a")} ${name} rail is ${L} m long. By how much does it lengthen when its temperature rises by ${dT} °C? (Linear expansivity of ${name} = ${sci(alpha, 2)} per °C)`,
      ans: mm,
      unit: "mm",
      wrong: [mm * 10, mm / 10, alpha * L * 1000, alpha * dT * 1000],
      why: `ΔL = αLΔT = ${sci(alpha, 2)} × ${L} × ${dT} = ${num(dL)} m = ${num(mm)} mm.`,
    });
  }),
  gen("boyle", (r) => {
    const P1 = r.int(2, 10) * 50;
    const V1 = r.int(2, 12);
    const P2 = P1 * r.pick([0.5, 1.5, 2, 2.5, 3, 4]);
    const V2 = (P1 * V1) / P2;
    return numItem({
      q: `A gas at ${P1} kPa occupies ${V1} L. At constant temperature, its pressure changes to ${num(P2)} kPa. What is its new volume?`,
      ans: V2,
      unit: "L",
      wrong: pos([(P2 * V1) / P1, V1 * (P2 / P1 + 1), V1 + (P2 - P1) / 100]),
      why: `Boyle's law: P₁V₁ = P₂V₂, so V₂ = ${P1} × ${V1} ÷ ${num(P2)} = ${num(V2)} L.`,
    });
  }),
  gen("charles", (r) => {
    const T1 = r.pick([250, 273, 300, 350, 400]);
    const T2 = r.pick([300, 323, 350, 373, 400, 450, 500, 600]);
    if (T1 === T2) return null;
    const V1 = r.int(2, 12) / 2;
    const C1 = T1 - 273;
    const C2 = T2 - 273;
    const V2 = (V1 * T2) / T1;
    return numItem({
      q: `A gas occupies ${num(V1)} L at ${num(C1)} °C. At constant pressure it is ${T2 > T1 ? "heated" : "cooled"} to ${num(C2)} °C. What is its new volume? (Use K = °C + 273.)`,
      ans: V2,
      unit: "L",
      wrong: pos([(V1 * C2) / C1, (V1 * T1) / T2, V1 + (C2 - C1) / 100]),
      why: `Charles's law uses kelvin: V₂ = V₁ × T₂ ÷ T₁ = ${num(V1)} × ${T2} ÷ ${T1} = ${num(V2)} L.`,
    });
  }),
  gen("first-law", (r) => {
    const Q = r.int(2, 30) * 50;
    const W = r.int(1, 25) * 20;
    const onGas = r.next() < 0.3;
    const dU = onGas ? Q + W : Q - W;
    return numItem({
      q: onGas
        ? `A gas absorbs ${Q} J of heat while ${W} J of work is done on it. What is the change in its internal energy?`
        : `A gas absorbs ${Q} J of heat and does ${W} J of work on its surroundings. What is the change in its internal energy?`,
      ans: dU,
      unit: "J",
      wrong: [onGas ? Q - W : Q + W, W - Q, Q],
      why: onGas
        ? `ΔU = Q + (work done on the gas) = ${Q} + ${W} = ${num(dU)} J.`
        : `First law: ΔU = Q − W = ${Q} − ${W} = ${num(dU)} J.`,
    });
  }),
  gen("carnot", (r) => {
    const ThC = r.pick([227, 327, 427, 527, 627, 727]);
    const TcC = r.pick([27, 77, 127, 177]);
    const Th = ThC + 273;
    const Tc = TcC + 273;
    const eta = (1 - Tc / Th) * 100;
    return numItem({
      q: `A heat engine works between a hot reservoir at ${ThC} °C and a cold reservoir at ${TcC} °C. What is its maximum possible (Carnot) efficiency? (Use K = °C + 273.)`,
      ans: eta,
      format: (x) => `${num(x)}%`,
      wrong: [(1 - TcC / ThC) * 100, (Tc / Th) * 100, (TcC / ThC) * 100],
      why: `Use kelvin: T_H = ${Th} K and T_C = ${Tc} K. η = 1 − T_C ÷ T_H = 1 − ${Tc} ÷ ${Th} = ${num(eta)}%.`,
    });
  }),
  gen("engine-efficiency", (r) => {
    const Qh = r.int(4, 40) * 100;
    const Qc = Qh * r.pick([0.4, 0.5, 0.6, 0.65, 0.7, 0.75, 0.8]);
    const eta = ((Qh - Qc) / Qh) * 100;
    return numItem({
      q: `An engine takes in ${num(Qh)} J of heat from a hot source and releases ${num(Qc)} J to a cold sink. What is its efficiency?`,
      ans: eta,
      format: (x) => `${num(x)}%`,
      wrong: [(Qc / Qh) * 100, (Qh / Qc) * 100, ((Qh - Qc) / Qc) * 100],
      why: `Work done = ${num(Qh)} − ${num(Qc)} = ${num(Qh - Qc)} J. Efficiency = work ÷ heat in × 100 = ${num(eta)}%.`,
    });
  }),
  gen("mixing", (r) => {
    const m1 = r.int(1, 6) / 2;
    const m2 = r.int(1, 6) / 2;
    const T1 = r.int(12, 19) * 5;
    const T2 = r.int(2, 6) * 5;
    if (m1 === m2) return null;
    const Tf = (m1 * T1 + m2 * T2) / (m1 + m2);
    return numItem({
      q: `${num(m1)} kg of water at ${T1} °C is mixed with ${num(m2)} kg of water at ${T2} °C. Ignoring heat losses, what is the final temperature?`,
      ans: Tf,
      unit: "°C",
      wrong: [(T1 + T2) / 2, (m2 * T1 + m1 * T2) / (m1 + m2), T1 - T2],
      why: `Heat lost = heat gained: ${num(m1)}(${T1} − T) = ${num(m2)}(T − ${T2}), so T = (${num(m1)} × ${T1} + ${num(m2)} × ${T2}) ÷ ${num(m1 + m2)} = ${num(Tf)} °C.`,
    });
  }),
  gen("ideal-gas", (r) => {
    const n = r.pick([0.5, 1, 1.5, 2, 3]);
    const T = r.pick([273, 300, 350, 400]);
    const V = r.pick([0.01, 0.02, 0.025, 0.05, 0.1]);
    const P = (n * 8.31 * T) / V;
    return numItem({
      q: `${num(n)} mol of an ideal gas at ${T} K occupies ${num(V)} m³. What is its pressure? (R = 8.31 J/mol·K)`,
      ans: P,
      unit: "Pa",
      wrong: [(n * 8.31 * V) / T, n * 8.31 * T * V, (8.31 * T) / V],
      why: `PV = nRT, so P = nRT ÷ V = ${num(n)} × 8.31 × ${T} ÷ ${num(V)} = ${num(P)} Pa.`,
    });
  }),
];

/* ───────────────────────── ch-9 Electrostatics ───────────────────────── */

const electrostaticsFacts: FactRow[] = [
  [
    "electric charge",
    "a property of matter that makes it feel a force in an electric field, either positive or negative",
  ],
  [
    "Coulomb's law",
    "the force between two point charges is proportional to the product of the charges and inversely proportional to the square of their separation",
  ],
  ["a conductor", "a material in which charges can move freely, such as copper"],
  ["an insulator", "a material in which charges cannot move freely, such as rubber or glass"],
  [
    "charging by friction",
    "charging two different materials by rubbing them together, so electrons move from one to the other",
    "A plastic comb picks up small pieces of paper after it is run through dry hair.",
  ],
  [
    "charging by induction",
    "charging a conductor without touching it, by holding a charged object near it and briefly earthing it",
  ],
  ["an electric field", "the region around a charge in which another charge feels a force"],
  [
    "electric field lines",
    "imaginary lines showing the direction of the force on a positive test charge, pointing away from positive charges",
  ],
  [
    "electric potential",
    "the work done per unit charge in bringing a positive charge from infinity to a point",
  ],
  ["potential difference", "the work done per unit charge in moving a charge between two points"],
  [
    "an equipotential surface",
    "a surface on which every point has the same potential, so no work is done moving a charge along it",
  ],
  [
    "a capacitor",
    "a device that stores charge and energy, usually two conducting plates separated by an insulator",
    "A camera flash stores energy and then releases it in a quick burst.",
  ],
  [
    "a dielectric",
    "an insulating material placed between capacitor plates to increase the capacitance",
  ],
  [
    "an electroscope",
    "an instrument that detects charge, whose thin leaves spread apart when charged",
  ],
  ["the conservation of charge", "the total charge of an isolated system never changes"],
  [
    "the quantisation of charge",
    "every charge is a whole-number multiple of the elementary charge, 1.6 × 10⁻¹⁹ C",
  ],
  [
    "earthing",
    "connecting a conductor to the ground so that excess charge can flow away safely",
    "A metal chain or strip hangs from a fuel truck to touch the road.",
  ],
  [
    "a lightning conductor",
    "a pointed metal rod on a tall building, connected to the ground, that safely carries lightning current into the earth",
  ],
  [
    "a Faraday cage",
    "a closed conducting shell that keeps the electric field inside it at zero",
    "People inside a metal car are protected if lightning strikes it.",
  ],
];

const electrostaticsGens: Generator[] = [
  gen("coulomb", (r) => {
    const q1 = r.int(1, 9);
    const q2 = r.int(1, 9);
    const d = r.pick([0.05, 0.1, 0.2, 0.3, 0.5, 1]);
    const F = (K * q1 * 1e-6 * q2 * 1e-6) / (d * d);
    const sign = r.next() < 0.5 ? "+" : "−";
    return numItem({
      q: `Two point charges of +${q1} µC and ${sign}${q2} µC are ${num(d)} m apart. What is the magnitude of the force between them? (k = 9.0 × 10⁹ N·m²/C²)`,
      ans: F,
      unit: "N",
      wrong: [(K * q1 * 1e-6 * q2 * 1e-6) / d, (K * q1 * q2) / (d * d), F * d * d],
      why: `F = kq₁q₂ ÷ r² = 9.0 × 10⁹ × ${q1} × 10⁻⁶ × ${q2} × 10⁻⁶ ÷ ${num(d)}² = ${num(F)} N. The force is ${sign === "+" ? "repulsive" : "attractive"}.`,
    });
  }),
  gen("coulomb-ratio", (r) => {
    const a = r.pick([1, 2, 3]);
    const b = r.pick([1, 2, 4]);
    const k = r.pick([2, 3, 0.5]);
    const n = a * b;
    const changes = [
      a > 1 ? `one charge is multiplied by ${a}` : "",
      b > 1 ? `the other charge is multiplied by ${b}` : "",
      k === 0.5 ? "the separation is halved" : `the separation is multiplied by ${k}`,
    ].filter(Boolean);
    const ans = k === 0.5 ? ratioText(n * 4, 1) : ratioText(n, k * k);
    const w =
      k === 0.5
        ? [ratioText(n * 2, 1), ratioText(n, 4), ratioText(n, 2)]
        : [ratioText(n, k), ratioText(n * k * k, 1), ratioText(n * k, 1)];
    return textItem(
      `Two point charges repel with a force F. If ${changes.join(" and ")}, what is the new force?`,
      ans,
      w,
      `F ∝ q₁q₂ ÷ r², so the force is multiplied by ${n} ÷ ${k === 0.5 ? "(½)²" : `${k}²`}, giving ${ans}.`,
    );
  }),
  gen("field-strength", (r) => {
    const q = r.int(1, 9);
    const unit = r.pick(["nC", "µC"] as const);
    const qc = q * (unit === "nC" ? 1e-9 : 1e-6);
    const d = r.pick([0.1, 0.2, 0.3, 0.5, 1, 2]);
    const E = (K * qc) / (d * d);
    return numItem({
      q: `What is the electric field strength ${num(d)} m from a point charge of +${q} ${unit}? (k = 9.0 × 10⁹ N·m²/C²)`,
      ans: E,
      unit: "N/C",
      wrong: [(K * qc) / d, K * qc * d * d, qc / (d * d)],
      why: `E = kq ÷ r² = 9.0 × 10⁹ × ${q} × 10${sup(unit === "nC" ? -9 : -6)} ÷ ${num(d)}² = ${num(E)} N/C.`,
    });
  }),
  gen("force-in-field", (r) => {
    const E = r.int(1, 50) * 100;
    if (r.next() < 0.5) {
      const F = E_CHARGE * E;
      return numItem({
        q: `An electron (charge magnitude 1.6 × 10⁻¹⁹ C) is in a uniform electric field of ${num(E)} N/C. What is the magnitude of the force on it?`,
        ans: F,
        unit: "N",
        format: (x) => sci(x, 3),
        wrong: [E / E_CHARGE, E_CHARGE / E, E_CHARGE * E * E],
        why: `F = qE = 1.6 × 10⁻¹⁹ × ${num(E)} = ${sci(F)} N.`,
      });
    }
    const q = r.int(1, 9);
    const F = q * 1e-6 * E;
    return numItem({
      q: `A +${q} µC charge is placed in a uniform electric field of ${num(E)} N/C. What force acts on it?`,
      ans: F,
      unit: "N",
      wrong: [q * E, E / (q * 1e-6), F * 1000],
      why: `F = qE = ${q} × 10⁻⁶ × ${num(E)} = ${num(F)} N.`,
    });
  }),
  gen("potential", (r) => {
    const q = r.int(1, 9);
    const d = r.pick([0.1, 0.2, 0.3, 0.5, 0.6, 1]);
    const V = (K * q * 1e-9) / d;
    return numItem({
      q: `What is the electric potential ${num(d)} m from a point charge of +${q} nC? (k = 9.0 × 10⁹ N·m²/C²)`,
      ans: V,
      unit: "V",
      wrong: [(K * q * 1e-9) / (d * d), K * q * 1e-9 * d, V * 1000],
      why: `V = kq ÷ r = 9.0 × 10⁹ × ${q} × 10⁻⁹ ÷ ${num(d)} = ${num(V)} V.`,
    });
  }),
  gen("work-on-charge", (r) => {
    const q = r.int(1, 20);
    const V = r.pick([1.5, 3, 6, 9, 12, 24, 100, 230]);
    const W = q * 1e-6 * V;
    return numItem({
      q: `How much work is done in moving a ${q} µC charge through a potential difference of ${num(V)} V?`,
      ans: W,
      unit: "J",
      format: (x) => sci(x, 3),
      wrong: [V / (q * 1e-6), q * V, (q * 1e-6) / V],
      why: `W = qV = ${q} × 10⁻⁶ × ${num(V)} = ${sci(W)} J.`,
    });
  }),
  gen("capacitance", (r) => {
    const C = r.pick([2, 4, 5, 10, 22, 47, 100]);
    const V = r.pick([3, 6, 9, 12, 20, 50]);
    const Q = C * V;
    if (r.next() < 0.5) {
      return numItem({
        q: `A capacitor stores ${num(Q)} µC of charge when connected to ${V} V. What is its capacitance?`,
        ans: C,
        unit: "µF",
        wrong: [Q * V, V / Q, Q - V],
        why: `C = Q ÷ V = ${num(Q)} µC ÷ ${V} V = ${C} µF.`,
      });
    }
    return numItem({
      q: `A ${C} µF capacitor is connected to a ${V} V supply. How much charge does it store?`,
      ans: Q,
      unit: "µC",
      wrong: [C / V, V / C, 0.5 * C * V],
      why: `Q = CV = ${C} µF × ${V} V = ${num(Q)} µC.`,
    });
  }),
  gen("parallel-plate", (r) => {
    const A = r.pick([0.01, 0.02, 0.05, 0.1, 0.2]);
    const dmm = r.pick([0.5, 1, 2, 5]);
    const C = (8.85e-12 * A) / (dmm / 1000);
    return numItem({
      q: `A parallel-plate capacitor has plates of area ${num(A)} m² separated by ${num(dmm)} mm of air. What is its capacitance? (ε₀ = 8.85 × 10⁻¹² F/m)`,
      ans: C,
      unit: "F",
      format: (x) => sci(x, 3),
      wrong: [(8.85e-12 * A) / dmm, 8.85e-12 * A * (dmm / 1000), (8.85e-12 * (dmm / 1000)) / A],
      why: `C = ε₀A ÷ d = 8.85 × 10⁻¹² × ${num(A)} ÷ ${num(dmm / 1000)} = ${sci(C)} F.`,
    });
  }),
  gen("capacitor-energy", (r) => {
    const C = r.pick([10, 22, 47, 100, 220, 470, 1000]);
    const V = r.pick([3, 6, 9, 12, 20, 50]);
    const U = 0.5 * C * 1e-6 * V * V;
    return numItem({
      q: `How much energy is stored in a ${C} µF capacitor charged to ${V} V?`,
      ans: U,
      unit: "J",
      wrong: [C * 1e-6 * V * V, 0.5 * C * 1e-6 * V, 0.5 * C * V * V],
      why: `U = ½CV² = ½ × ${C} × 10⁻⁶ × ${V}² = ${num(U)} J.`,
    });
  }),
  gen("capacitor-combination", (r) => {
    const C1 = r.pick([2, 3, 4, 6, 10, 12]);
    const C2 = r.pick([2, 3, 4, 6, 10, 12]);
    const series = r.next() < 0.5;
    const ans = series ? (C1 * C2) / (C1 + C2) : C1 + C2;
    return numItem({
      q: `Capacitors of ${C1} µF and ${C2} µF are connected in ${series ? "series" : "parallel"}. What is the total capacitance?`,
      ans,
      unit: "µF",
      wrong: [series ? C1 + C2 : (C1 * C2) / (C1 + C2), (C1 + C2) / 2, C1 * C2],
      why: series
        ? `In series: 1/C = 1/${C1} + 1/${C2}, so C = ${C1} × ${C2} ÷ (${C1} + ${C2}) = ${num(ans)} µF.`
        : `In parallel, capacitances add: ${C1} + ${C2} = ${ans} µF.`,
    });
  }),
  gen("electron-count", (r) => {
    const q = r.int(1, 99) / 10;
    const n = (q * 1e-6) / E_CHARGE;
    return numItem({
      q: `How many electrons must be removed from a neutral object to give it a charge of +${num(q)} µC? (e = 1.6 × 10⁻¹⁹ C)`,
      ans: n,
      format: (x) => sci(x, 3),
      wrong: [q / E_CHARGE, q * 1e-6 * E_CHARGE, (q * 1e-3) / E_CHARGE],
      why: `n = Q ÷ e = ${num(q)} × 10⁻⁶ ÷ 1.6 × 10⁻¹⁹ = ${sci(n)} electrons.`,
    });
  }),
  gen("charge-sharing", (r) => {
    const q1 = r.int(-4, 10) * 2;
    const q2 = r.int(-6, 6) * 2;
    if (q1 === q2) return null;
    const each = (q1 + q2) / 2;
    const show = (x: number) => `${x > 0 ? "+" : ""}${num(x)} µC`;
    return textItem(
      `Two identical metal spheres carry charges of ${show(q1)} and ${show(q2)}. They are touched together and then separated. What is the charge on each sphere?`,
      show(each),
      [show(q1 + q2), show(Math.abs(q1 - q2) / 2), show(q1), show(q2)],
      `Charge is conserved and shared equally between identical spheres: (${num(q1)} + ${num(q2)}) ÷ 2 = ${show(each)}.`,
    );
  }),
];

/* ───────────────────────── ch-10 Current Electricity ───────────────────────── */

const circuitsFacts: FactRow[] = [
  ["electric current", "the rate of flow of electric charge, measured in amperes"],
  ["resistance", "the opposition to the flow of current, measured in ohms"],
  [
    "Ohm's law",
    "the current through a metallic conductor at constant temperature is proportional to the potential difference across it",
  ],
  [
    "resistivity",
    "a property of a material: the resistance of a sample 1 m long with a 1 m² cross-section",
  ],
  [
    "electromotive force (emf)",
    "the energy given to each coulomb of charge by a source such as a battery",
  ],
  [
    "internal resistance",
    "the resistance inside a source, which makes its terminal voltage fall when current flows",
  ],
  [
    "a series circuit",
    "a circuit with a single path, in which the same current flows through every component",
    "When one bulb in an old string of decorative lights fails, all of them go out.",
  ],
  [
    "a parallel circuit",
    "a circuit with several branches, each of which gets the full supply voltage",
    "Switching off one lamp in a house does not switch off the others.",
  ],
  [
    "Kirchhoff's current law",
    "the total current flowing into a junction equals the total current flowing out, because charge is conserved",
  ],
  [
    "Kirchhoff's voltage law",
    "around any closed loop, the sum of the emfs equals the sum of the potential drops, because energy is conserved",
  ],
  ["an ammeter", "an instrument with very low resistance, connected in series to measure current"],
  [
    "a voltmeter",
    "an instrument with very high resistance, connected in parallel to measure potential difference",
  ],
  ["a fuse", "a thin wire that melts and breaks the circuit when the current becomes too large"],
  [
    "a short circuit",
    "an unintended low-resistance path that lets a dangerously large current flow",
  ],
  ["direct current (DC)", "current that flows in one direction only, as from a battery"],
  [
    "alternating current (AC)",
    "current that reverses direction many times a second, as in mains electricity",
  ],
  ["a superconductor", "a material that has zero resistance below a certain critical temperature"],
  [
    "a semiconductor",
    "a material such as silicon whose conductivity lies between that of conductors and insulators",
  ],
  [
    "electrical power",
    "the rate at which electrical energy is converted to other forms, equal to voltage times current",
  ],
];

const circuitsGens: Generator[] = [
  gen("ohm", (r) => {
    const R = r.pick([2, 4, 5, 6, 8, 10, 12, 15, 20, 47, 100]);
    const I = r.pick([0.1, 0.2, 0.25, 0.5, 1, 1.5, 2, 3]);
    const V = R * I;
    const mode = r.int(0, 2);
    if (mode === 0) {
      return numItem({
        q: `A current of ${num(I)} A flows through a ${R} Ω resistor. What is the potential difference across it?`,
        ans: V,
        unit: "V",
        wrong: [R / I, I / R, R + I],
        why: `V = IR = ${num(I)} × ${R} = ${num(V)} V.`,
      });
    }
    if (mode === 1) {
      return numItem({
        q: `A ${exact(V)} V potential difference is applied across a ${R} Ω resistor. What current flows?`,
        ans: I,
        unit: "A",
        wrong: [V * R, R / V, V - R].filter((x) => x > 0),
        why: `I = V ÷ R = ${exact(V)} ÷ ${R} = ${num(I)} A.`,
      });
    }
    return numItem({
      q: `A current of ${num(I)} A flows when ${exact(V)} V is applied across a component. What is its resistance?`,
      ans: R,
      unit: "Ω",
      wrong: [V * I, I / V, V - I].filter((x) => x > 0),
      why: `R = V ÷ I = ${exact(V)} ÷ ${num(I)} = ${R} Ω.`,
    });
  }),
  gen("series-parallel", (r) => {
    const R1 = r.pick([2, 3, 4, 6, 8, 10, 12, 20, 30]);
    const R2 = r.pick([2, 3, 4, 6, 8, 10, 12, 20, 30]);
    const series = r.next() < 0.5;
    const ans = series ? R1 + R2 : (R1 * R2) / (R1 + R2);
    return numItem({
      q: `Resistors of ${R1} Ω and ${R2} Ω are connected in ${series ? "series" : "parallel"}. What is their combined resistance?`,
      ans,
      unit: "Ω",
      wrong: [series ? (R1 * R2) / (R1 + R2) : R1 + R2, (R1 + R2) / 2, R1 * R2],
      why: series
        ? `In series, resistances add: ${R1} + ${R2} = ${ans} Ω.`
        : `In parallel: 1/R = 1/${R1} + 1/${R2}, so R = ${R1} × ${R2} ÷ (${R1} + ${R2}) = ${num(ans)} Ω.`,
    });
  }),
  gen("mixed-network", (r) => {
    const R1 = r.pick([2, 4, 5, 10]);
    const R2 = r.pick([4, 6, 12, 20]);
    const R3 = r.pick([4, 6, 12, 20]);
    const par = (R2 * R3) / (R2 + R3);
    const total = R1 + par;
    return numItem({
      q: `A ${R1} Ω resistor is connected in series with a parallel pair of ${R2} Ω and ${R3} Ω resistors. What is the total resistance?`,
      ans: total,
      unit: "Ω",
      wrong: [R1 + R2 + R3, (R1 * (R2 + R3)) / (R1 + R2 + R3), par],
      why: `The parallel pair gives ${R2} × ${R3} ÷ (${R2} + ${R3}) = ${num(par)} Ω. Adding ${R1} Ω in series gives ${num(total)} Ω.`,
    });
  }),
  gen("electric-power", (r) => {
    const mode = r.int(0, 2);
    if (mode === 0) {
      const V = r.pick([6, 12, 24, 110, 220, 230]);
      const I = r.pick([0.5, 1, 2, 2.5, 4, 5, 10]);
      return numItem({
        q: `An appliance draws ${num(I)} A from a ${V} V supply. What is its power?`,
        ans: V * I,
        unit: "W",
        wrong: [V / I, I / V, V * I * I],
        why: `P = VI = ${V} × ${num(I)} = ${num(V * I)} W.`,
      });
    }
    if (mode === 1) {
      const I = r.pick([0.5, 1, 2, 3, 4, 5]);
      const R = r.pick([2, 4, 5, 10, 20, 50]);
      return numItem({
        q: `A current of ${num(I)} A flows through a ${R} Ω resistor. How much power is turned into heat?`,
        ans: I * I * R,
        unit: "W",
        wrong: [I * R, (I * R * R) / 1, R / (I * I)],
        why: `P = I²R = ${num(I)}² × ${R} = ${num(I * I * R)} W.`,
      });
    }
    const V = r.pick([6, 12, 24, 220, 230]);
    const R = r.pick([2, 4, 6, 10, 20, 50, 100]);
    return numItem({
      q: `A ${R} Ω heating element is connected across ${V} V. What power does it use?`,
      ans: (V * V) / R,
      unit: "W",
      wrong: [V / R, V * R, (V * V) / (2 * R)],
      why: `P = V² ÷ R = ${V}² ÷ ${R} = ${num((V * V) / R)} W.`,
    });
  }),
  gen("energy-cost", (r) => {
    const P = r.pick([60, 100, 500, 1000, 1500, 2000, 2500]);
    const h = r.pick([2, 3, 4, 5, 6, 8]);
    const days = r.pick([7, 10, 30]);
    const price = r.pick([0.5, 0.75, 1, 1.5, 2]);
    const kwh = (P / 1000) * h * days;
    const cost = kwh * price;
    return numItem({
      q: `A ${num(P)} W appliance runs for ${h} hours a day for ${days} days. If electricity costs ${num(price)} birr per kWh, what is the cost of the energy used?`,
      ans: cost,
      unit: "birr",
      wrong: [P * h * days * price, (P / 1000) * h * price, kwh / price],
      why: `Energy = ${num(P / 1000)} kW × ${h} h × ${days} = ${num(kwh)} kWh. Cost = ${num(kwh)} × ${num(price)} = ${num(cost)} birr.`,
    });
  }),
  gen("charge-current", (r) => {
    const I = r.pick([0.2, 0.5, 1, 1.5, 2, 3, 5]);
    const t = r.pick([10, 30, 60, 120, 300]);
    const Q = I * t;
    if (r.next() < 0.6) {
      return numItem({
        q: `A current of ${num(I)} A flows for ${t} s. How much charge passes a point in the circuit?`,
        ans: Q,
        unit: "C",
        wrong: [I / t, t / I, I * t * 60],
        why: `Q = It = ${num(I)} × ${t} = ${num(Q)} C.`,
      });
    }
    const n = Q / E_CHARGE;
    return numItem({
      q: `A current of ${num(I)} A flows for ${t} s. How many electrons pass a point in the circuit? (e = 1.6 × 10⁻¹⁹ C)`,
      ans: n,
      format: (x) => sci(x, 3),
      wrong: [Q * E_CHARGE, I / E_CHARGE, Q / E_CHARGE / 1000],
      why: `Q = It = ${num(Q)} C, and n = Q ÷ e = ${num(Q)} ÷ 1.6 × 10⁻¹⁹ = ${sci(n)}.`,
    });
  }),
  gen("resistivity", (r) => {
    const materials = [
      ["copper", 1.7e-8],
      ["aluminium", 2.8e-8],
      ["nichrome", 1.1e-6],
    ] as const;
    const [name, rho] = r.pick(materials);
    const L = r.pick([1, 2, 5, 10, 20, 50, 100]);
    const A = r.pick([0.5e-6, 1e-6, 2e-6, 2.5e-6]);
    const R = (rho * L) / A;
    return numItem({
      q: `${cap(articleFor(name) ?? "a")} ${name} wire (resistivity ${sci(rho, 2)} Ω·m) is ${L} m long with a cross-sectional area of ${sci(A, 2)} m². What is its resistance?`,
      ans: R,
      unit: "Ω",
      wrong: [(rho * A) / L, rho * L * A, rho / (L * A)],
      why: `R = ρL ÷ A = ${sci(rho, 2)} × ${L} ÷ ${sci(A, 2)} = ${num(R)} Ω.`,
    });
  }),
  gen("internal-resistance", (r) => {
    const emf = r.pick([1.5, 3, 4.5, 6, 9, 12]);
    const rin = r.pick([0.1, 0.2, 0.5, 1]);
    const R = r.pick([1, 2, 2.5, 4, 5, 10]);
    const I = emf / (R + rin);
    if (r.next() < 0.5) {
      return numItem({
        q: `A battery with emf ${num(emf)} V and internal resistance ${num(rin)} Ω is connected to a ${num(R)} Ω resistor. What current flows?`,
        ans: I,
        unit: "A",
        wrong: [emf / R, emf / rin, emf / (R - rin)].filter((x) => x > 0),
        why: `I = ε ÷ (R + r) = ${num(emf)} ÷ (${num(R)} + ${num(rin)}) = ${num(I)} A.`,
      });
    }
    const Vt = emf - I * rin;
    return numItem({
      q: `A battery with emf ${num(emf)} V and internal resistance ${num(rin)} Ω is connected to a ${num(R)} Ω resistor. What is the terminal voltage?`,
      ans: Vt,
      unit: "V",
      wrong: [emf, I * rin, emf + I * rin],
      why: `I = ${num(emf)} ÷ ${num(R + rin)} = ${num(I)} A, so V = ε − Ir = ${num(emf)} − ${num(I)} × ${num(rin)} = ${num(Vt)} V.`,
    });
  }),
  gen("junction", (r) => {
    const a = r.int(1, 12) / 2;
    const b = r.int(1, 12) / 2;
    const c = r.int(1, Math.max(1, Math.floor((a + b) * 2) - 1)) / 2;
    const d = a + b - c;
    if (d <= 0 || c === d) return null;
    return numItem({
      q: `Currents of ${num(a)} A and ${num(b)} A flow into a junction. One wire carries ${num(c)} A out of the junction. What current flows out through the only other wire?`,
      ans: d,
      unit: "A",
      wrong: [a + b + c, a + b, Math.abs(a - b) || c / 2],
      why: `Kirchhoff's current law: current in = current out, so ${num(a)} + ${num(b)} = ${num(c)} + I, giving I = ${num(d)} A.`,
    });
  }),
  gen("current-divider", (r) => {
    const R1 = r.pick([2, 3, 4, 6, 12]);
    const R2 = r.pick([3, 4, 6, 12, 24]);
    if (R1 === R2) return null;
    const I = r.pick([1, 2, 3, 4, 6]);
    const I1 = (I * R2) / (R1 + R2);
    return numItem({
      q: `A total current of ${I} A splits between ${R1} Ω and ${R2} Ω resistors in parallel. How much current flows through the ${R1} Ω resistor?`,
      ans: I1,
      unit: "A",
      wrong: [(I * R1) / (R1 + R2), I / 2, I],
      why: `Current divides inversely with resistance: I₁ = I × R₂ ÷ (R₁ + R₂) = ${I} × ${R2} ÷ ${R1 + R2} = ${num(I1)} A.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: unitsFacts, gens: unitsGens, genShare: 0.6 },
  "ch-2": { facts: kinematicsFacts, gens: kinematicsGens, genShare: 0.75 },
  "ch-3": { facts: dynamicsFacts, gens: dynamicsGens, genShare: 0.7 },
  "ch-4": { facts: energyFacts, gens: energyGens, genShare: 0.7 },
  "ch-5": { facts: rotationFacts, gens: rotationGens, genShare: 0.7 },
  "ch-6": { facts: gravitationFacts, gens: gravitationGens, genShare: 0.65 },
  "ch-7": { facts: wavesFacts, gens: wavesGens, genShare: 0.65 },
  "ch-8": { facts: heatFacts, gens: heatGens, genShare: 0.65 },
  "ch-9": { facts: electrostaticsFacts, gens: electrostaticsGens, genShare: 0.65 },
  "ch-10": { facts: circuitsFacts, gens: circuitsGens, genShare: 0.7 },
};

export default spec;
