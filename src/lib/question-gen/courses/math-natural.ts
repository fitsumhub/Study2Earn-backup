/** Mathematics for Natural Sciences — worked-problem generators and key definitions per chapter. */

import { coef, exact, fixed, frac, num, poly, signed, sup } from "../format";
import { fracItem, gen, groupGen, numItem, pairGen, textItem } from "../helpers";
import {
  MINUS,
  choose,
  minusConst,
  nonZero,
  numList,
  ordinal,
  paren,
  pi,
  sub,
  surd,
} from "../mathtext";
import {
  cardsGen,
  coinsGen,
  conditionalGen,
  countingGen,
  diceGen,
  drawTwoGen,
  expectedValueGen,
  meanGen,
  medianGen,
  modeGen,
  probabilityRulesGen,
  spreadGen,
  zScoreGen,
} from "../shared/stats";
import type { CourseSpec, FactRow, Generator } from "../types";

const n = (x: number) => num(x);
const lin = (m: number, b: number, v = "x") =>
  poly(
    [
      [m, 1],
      [b, 0],
    ],
    v,
  );
const quad = (a: number, b: number, c: number, v = "x") =>
  poly(
    [
      [a, 2],
      [b, 1],
      [c, 0],
    ],
    v,
  );
/** a·xᵉ as text: term(6, 3) → "6x³", term(−1, 1) → "−x", term(4, 0) → "4". */
const term = (c: number, e: number, v = "x") =>
  e === 0 ? n(c) : coef(c, e === 1 ? v : `${v}${sup(e)}`);

/** c(expression) with c = 1 and c = −1 written naturally: times(3, "x + 1") → "3(x + 1)". */
const times = (c: number, expression: string) =>
  c === 1 ? `(${expression})` : c === -1 ? `${MINUS}(${expression})` : `${n(c)}(${expression})`;

/** Polynomial with fractional coefficients from [numerator, denominator, power]: "(2/3)x³ − (3/2)x² + 4x". */
function fracPoly(terms: ReadonlyArray<readonly [number, number, number]>, v = "x"): string {
  const parts: string[] = [];
  for (const [top, bottom, power] of terms) {
    if (top === 0) continue;
    const size = frac(Math.abs(top), bottom);
    const coefText = power > 0 && size === "1" ? "" : size.includes("/") ? `(${size})` : size;
    const body = `${coefText}${power === 0 ? "" : power === 1 ? v : `${v}${sup(power)}`}`;
    if (parts.length === 0) parts.push(top < 0 ? `${MINUS}${body}` : body);
    else parts.push(`${top < 0 ? MINUS : "+"} ${body}`);
  }
  return parts.join(" ") || "0";
}

/* ───────────────────────── ch-1 Functions & Graphs ───────────────────────── */

const functionsFacts: FactRow[] = [
  [
    "a function",
    "a rule that assigns to each element of its domain exactly one element of its codomain",
  ],
  ["the domain of a function", "the set of all input values for which the function is defined"],
  ["the range of a function", "the set of all output values the function actually takes"],
  [
    "a one-to-one function",
    "a function in which different inputs always give different outputs",
    "f(x) = 2x + 1 never gives the same output for two different inputs.",
  ],
  [
    "an inverse function",
    "a function that undoes another, so that applying one after the other gives back the original input",
  ],
  [
    "a composite function",
    "a function formed by applying one function to the output of another, written (f ∘ g)(x) = f(g(x))",
  ],
  [
    "an even function",
    "a function with f(−x) = f(x) for every x, whose graph is symmetric about the y-axis",
    "f(x) = x² gives the same output for 3 and −3.",
  ],
  [
    "an odd function",
    "a function with f(−x) = −f(x) for every x, whose graph is symmetric about the origin",
    "f(x) = x³ gives 8 at x = 2 and −8 at x = −2.",
  ],
  [
    "the vertical line test",
    "a graph represents a function if no vertical line crosses it more than once",
  ],
  [
    "the horizontal line test",
    "a function is one-to-one if no horizontal line crosses its graph more than once",
  ],
  [
    "a vertical asymptote",
    "a vertical line x = a near which the function values grow without bound",
    "The graph of y = 1/(x − 2) shoots up or down without limit near x = 2.",
  ],
  [
    "a polynomial function",
    "a function of the form aₙxⁿ + … + a₁x + a₀, where n is a whole number",
  ],
  ["a rational function", "a quotient of two polynomial functions, such as (x + 1)/(x − 2)"],
  [
    "an exponential function",
    "a function of the form f(x) = aˣ with a > 0 and a ≠ 1, whose variable is in the exponent",
  ],
  ["a logarithmic function", "the inverse of an exponential function, f(x) = logₐ x"],
];

const TRANSFORMS: ReadonlyArray<readonly [string, string, string]> = [
  [
    "y = f(x) + 3",
    "the graph of f moved 3 units up",
    "adding 3 to every output raises each point by 3",
  ],
  [
    "y = f(x) − 3",
    "the graph of f moved 3 units down",
    "subtracting 3 from every output lowers each point by 3",
  ],
  [
    "y = f(x − 3)",
    "the graph of f moved 3 units to the right",
    "each output now appears 3 units later along the x-axis",
  ],
  [
    "y = f(x + 3)",
    "the graph of f moved 3 units to the left",
    "each output now appears 3 units earlier along the x-axis",
  ],
  ["y = −f(x)", "the graph of f reflected in the x-axis", "every output changes sign"],
  ["y = f(−x)", "the graph of f reflected in the y-axis", "the input x is replaced by −x"],
  [
    "y = 3f(x)",
    "the graph of f stretched vertically by a factor of 3",
    "every output is multiplied by 3",
  ],
  [
    "y = f(3x)",
    "the graph of f compressed horizontally by a factor of 3",
    "the same outputs are reached at one third of the x-values",
  ],
];

const functionsGens: Generator[] = [
  gen("evaluate", (r) => {
    const a = nonZero(r, -4, 5);
    const b = nonZero(r, -9, 9);
    const c = nonZero(r, -9, 9);
    const k = nonZero(r, -4, 4);
    const ans = a * k * k + b * k + c;
    return numItem({
      q: `If f(x) = ${quad(a, b, c)}, what is f(${n(k)})?`,
      ans,
      wrong: [
        a * k * k - b * k + c,
        -a * k * k + b * k + c,
        a * k * k + b * k,
        (a * k) ** 2 + b * k + c,
      ],
      why: `f(${n(k)}) = ${n(a)} × ${paren(k)}² + ${paren(b)} × ${paren(k)} + ${paren(c)} = ${n(ans)}.`,
    });
  }),
  gen("composite", (r) => {
    const m = nonZero(r, -4, 5);
    const p = r.int(-9, 9);
    const s = nonZero(r, -4, 5);
    const t = r.int(-9, 9);
    const k = r.int(-5, 5);
    const gk = s * k + t;
    const fk = m * k + p;
    const ans = m * gk + p;
    return numItem({
      q: `If f(x) = ${lin(m, p)} and g(x) = ${lin(s, t)}, what is (f ∘ g)(${n(k)})?`,
      ans,
      wrong: [s * fk + t, fk * gk, fk + gk, m * s * k + p + t],
      why: `(f ∘ g)(${n(k)}) = f(g(${n(k)})). First g(${n(k)}) = ${n(gk)}, then f(${n(gk)}) = ${n(ans)}.`,
    });
  }),
  gen("domain", (r) => {
    const a = r.int(-9, 9);
    const A = n(a);
    const xa = minusConst(a);
    const ax = a === 0 ? "−x" : `${A} ${MINUS} x`;
    const type = r.int(0, 4);
    if (type === 0) {
      return textItem(
        `What is the domain of f(x) = √(${xa})?`,
        `x ≥ ${A}`,
        [`x > ${A}`, `x ≤ ${A}`, `all real x except x = ${A}`, `x ≥ ${n(-a)}`],
        `A square root needs a non-negative input: ${xa} ≥ 0, so x ≥ ${A}.`,
      );
    }
    if (type === 1) {
      return textItem(
        `What is the domain of f(x) = 1/(${xa})?`,
        `all real x except x = ${A}`,
        [`x > ${A}`, `x ≥ ${A}`, "all real numbers", `all real x except x = ${n(-a)}`],
        `The denominator cannot be zero: ${xa} ≠ 0, so x ≠ ${A}.`,
      );
    }
    if (type === 2) {
      return textItem(
        `What is the domain of f(x) = √(${ax})?`,
        `x ≤ ${A}`,
        [`x ≥ ${A}`, `x < ${A}`, `all real x except x = ${A}`, `x ≤ ${n(-a)}`],
        `The input of the square root must not be negative: ${ax} ≥ 0, so x ≤ ${A}.`,
      );
    }
    if (type === 3) {
      return textItem(
        `What is the domain of f(x) = ln(${xa})?`,
        `x > ${A}`,
        [`x ≥ ${A}`, `x < ${A}`, "all real numbers", `x > ${n(-a)}`],
        `A logarithm needs a positive input: ${xa} > 0, so x > ${A}.`,
      );
    }
    return textItem(
      `What is the domain of f(x) = 1/√(${xa})?`,
      `x > ${A}`,
      [`x ≥ ${A}`, `all real x except x = ${A}`, `x < ${A}`, "all real numbers"],
      `The square root needs ${xa} ≥ 0 and the denominator cannot be 0, so ${xa} > 0: x > ${A}.`,
    );
  }),
  gen("inverse", (r) => {
    const m = nonZero(r, -5, 6);
    const b = r.int(-9, 9);
    const t = r.int(-6, 6);
    if (m === 1 && b === 0) return null;
    const k = m * t + b;
    return numItem({
      q: `If f(x) = ${lin(m, b)}, what is f⁻¹(${n(k)})?`,
      ans: t,
      wrong: [m * k + b, (k + b) / m, k - b, k / m - b],
      why: `f⁻¹(${n(k)}) is the x with f(x) = ${n(k)}: x = (${n(k)} − ${paren(b)}) ÷ ${paren(m)} = ${n(t)}.`,
    });
  }),
  gen("slope", (r) => {
    const x1 = r.int(-6, 6);
    const y1 = r.int(-9, 9);
    const x2 = x1 + nonZero(r, -6, 6);
    const y2 = r.int(-9, 9);
    const dy = y2 - y1;
    const dx = x2 - x1;
    if (dy === 0) return null;
    return fracItem({
      q: `What is the slope of the line through (${n(x1)}, ${n(y1)}) and (${n(x2)}, ${n(y2)})?`,
      ans: [dy, dx],
      wrong: [
        [dx, dy],
        [-dy, dx],
        [y2 + y1, x2 + x1],
      ],
      why: `Slope = (y₂ − y₁) ÷ (x₂ − x₁) = (${n(y2)} − ${paren(y1)}) ÷ (${n(x2)} − ${paren(x1)}) = ${n(dy)} ÷ ${n(dx)} = ${frac(dy, dx)}.`,
    });
  }),
  gen("line-equation", (r) => {
    const m = nonZero(r, -5, 5);
    const x0 = nonZero(r, -5, 5);
    const y0 = r.int(-9, 9);
    const c = y0 - m * x0;
    const eq = (mm: number, cc: number) => `y = ${lin(mm, cc)}`;
    return textItem(
      `Which is the equation of the line with slope ${n(m)} that passes through (${n(x0)}, ${n(y0)})?`,
      eq(m, c),
      [eq(m, y0 + m * x0), eq(m, y0), eq(-m, c), eq(m, x0 - m * y0)],
      `y = mx + c with c = y₁ − m·x₁ = ${n(y0)} − ${paren(m)} × ${paren(x0)} = ${n(c)}, so ${eq(m, c)}.`,
    );
  }),
  gen("vertex", (r) => {
    const a = nonZero(r, -3, 3);
    const h = nonZero(r, -5, 5);
    const k = r.int(-9, 9);
    const b = -2 * a * h;
    const c = a * h * h + k;
    const pt = (x: number, y: number) => `(${n(x)}, ${n(y)})`;
    return textItem(
      `What is the vertex of the parabola y = ${quad(a, b, c)}?`,
      pt(h, k),
      [pt(-h, k), pt(h, c), pt(k, h), pt(-h, -k), pt(h, k + a)],
      `x = −b ÷ 2a = ${n(-b)} ÷ ${n(2 * a)} = ${n(h)}, and substituting gives y = ${n(k)}, so the vertex is ${pt(h, k)}.`,
    );
  }),
  groupGen(
    "parity",
    {
      "an even function": [
        "f(x) = x²",
        "f(x) = x⁴ − 3x²",
        "f(x) = cos x",
        "f(x) = |x|",
        "f(x) = x² + 1",
      ],
      "an odd function": [
        "f(x) = x³",
        "f(x) = sin x",
        "f(x) = x³ − x",
        "f(x) = 1/x",
        "f(x) = x⁵ + 2x",
      ],
      "neither even nor odd": [
        "f(x) = x + 1",
        "f(x) = x² + x",
        "f(x) = eˣ",
        "f(x) = (x − 1)²",
        "f(x) = x³ + 1",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      askNot: (label) =>
        label === "neither even nor odd"
          ? "Which of the following is either even or odd?"
          : `Which of the following is NOT ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
    },
  ),
  pairGen(
    "transformations",
    TRANSFORMS.map(([eq, effect]) => [eq, effect] as const),
    {
      ask: (eq) => `Compared with the graph of y = f(x), the graph of ${eq} is:`,
      askReverse: (effect) => `Which equation gives ${effect}?`,
      capitalize: true,
      explain: (eq, effect) => {
        const reason = TRANSFORMS.find(([e]) => e === eq)?.[2] ?? "";
        return `${eq} gives ${effect}: ${reason}.`;
      },
    },
  ),
  gen("is-function", (r) => {
    const relation = (bad: boolean) => {
      const xs = r.sample([1, 2, 3, 4, 5, 6, 7, 8], bad ? 3 : 4);
      const pairs = xs.map((x) => [x, r.int(1, 9)] as [number, number]);
      if (bad) {
        const [x0, y0] = pairs[0];
        let y = r.int(1, 9);
        if (y === y0) y = y0 === 9 ? 1 : y0 + 1;
        pairs.push([x0, y]);
      }
      return `{${r
        .shuffle(pairs)
        .map(([x, y]) => `(${x}, ${y})`)
        .join(", ")}}`;
    };
    const askNot = r.next() < 0.6;
    const answer = relation(askNot);
    const others = [relation(!askNot), relation(!askNot), relation(!askNot)];
    return textItem(
      askNot
        ? "Which of the following relations is NOT a function?"
        : "Which of the following relations is a function?",
      answer,
      others,
      askNot
        ? `In ${answer} one x-value is paired with two different y-values, so it is not a function. In the others every x-value appears once.`
        : `In ${answer} every x-value appears exactly once. Each of the others pairs one x-value with two different y-values.`,
    );
  }),
  gen("logarithm", (r) => {
    const base = r.pick([2, 3, 4, 5, 10]);
    const max = base === 2 ? 7 : base === 3 ? 5 : 4;
    const k = r.int(-3, max);
    const value = k >= 0 ? n(base ** k) : `1/${n(base ** -k)}`;
    return numItem({
      q: `What is log${sub(base)} ${value}?`,
      ans: k,
      wrong: [k + 1, k - 1, -k, base * k],
      why: `${base}${sup(k)} = ${value}, so log${sub(base)} ${value} = ${n(k)}.`,
    });
  }),
  gen("exponential-equation", (r) => {
    const base = r.pick([2, 3, 5]);
    const m = r.int(2, base === 2 ? 7 : 4);
    const c = nonZero(r, -3, 3);
    const x = m - c;
    return numItem({
      q: `Solve ${base}^(x ${signed(c)}) = ${n(base ** m)}.`,
      ans: x,
      wrong: [m + c, m, base ** m - c, m * c],
      why: `${n(base ** m)} = ${base}${sup(m)}, so x ${signed(c)} = ${m} and x = ${n(x)}.`,
    });
  }),
];

/* ───────────────────────── ch-2 Limits & Continuity ───────────────────────── */

const limitsFacts: FactRow[] = [
  [
    "the limit of a function at a point",
    "the value f(x) gets closer and closer to as x approaches that point",
  ],
  [
    "a one-sided limit",
    "the value a function approaches as x comes towards a point from one side only",
  ],
  [
    "continuity at a point",
    "the condition that f(a) is defined, the limit of f(x) as x → a exists, and the two are equal",
  ],
  [
    "a removable discontinuity",
    "a single missing or misplaced point on a graph that can be fixed by redefining the function there",
    "The function f(x) = (x² − 4)/(x − 2) is not defined at x = 2, but its limit there is 4.",
  ],
  [
    "a jump discontinuity",
    "a break where the left-hand and right-hand limits both exist but are different",
    "A parking fee that is 10 birr for up to one hour and 15 birr after that.",
  ],
  [
    "an infinite discontinuity",
    "a break where the function grows without bound near the point, as at a vertical asymptote",
    "f(x) = 1/x near x = 0.",
  ],
  [
    "the intermediate value theorem",
    "a continuous function on [a, b] takes every value between f(a) and f(b)",
    "Since f(1) < 0 and f(2) > 0 for f(x) = x³ − 2, the equation x³ = 2 has a root between 1 and 2.",
  ],
  [
    "the squeeze theorem",
    "if g(x) ≤ f(x) ≤ h(x) near a and both g and h approach L, then f also approaches L",
    "Since −x² ≤ x² sin(1/x) ≤ x², the limit of x² sin(1/x) as x → 0 is 0.",
  ],
  [
    "an indeterminate form",
    "an expression such as 0/0 or ∞/∞ whose limit cannot be decided without further work",
  ],
  [
    "a horizontal asymptote",
    "a line y = L that the graph approaches as x → ∞ or x → −∞",
    "The graph of y = (2x + 1)/(x − 3) approaches y = 2 for very large x.",
  ],
  [
    "a continuous function",
    "a function that is continuous at every point of its domain, so its graph has no breaks",
    "The graph of f(x) = x² + 3x can be drawn without lifting the pen.",
  ],
];

const limitsGens: Generator[] = [
  gen("limit-substitution", (r) => {
    const a = nonZero(r, -3, 4);
    const b = r.int(-9, 9);
    const c = r.int(-9, 9);
    const k = nonZero(r, -4, 4);
    const ans = a * k * k + b * k + c;
    return numItem({
      q: `Find the limit of ${quad(a, b, c)} as x → ${n(k)}.`,
      ans,
      wrong: [a * k * k - b * k + c, a * k + b * k + c, a * k * k + b * k, 0],
      why: `A polynomial is continuous, so substitute x = ${n(k)}: ${n(a)} × ${paren(k)}² + ${paren(b)} × ${paren(k)} + ${paren(c)} = ${n(ans)}.`,
    });
  }),
  gen("limit-factor", (r) => {
    const a = nonZero(r, -6, 6);
    const s = r.int(-6, 6);
    if (s === a) return null;
    const top = quad(1, -(a + s), a * s);
    const bottom = minusConst(a);
    const ans = a - s;
    return textItem(
      `Find the limit of (${top})/(${bottom}) as x → ${n(a)}.`,
      n(ans),
      [n(a + s), "0", "It does not exist", n(s - a), n(a)],
      `Substituting gives 0/0, so factor: ${top} = (${bottom})(${minusConst(s)}). Cancel (${bottom}) and substitute x = ${n(a)}: ${n(a)} − ${paren(s)} = ${n(ans)}.`,
    );
  }),
  gen("limit-infinity", (r) => {
    const type = r.int(0, 2);
    const a = nonZero(r, -6, 7);
    const d = nonZero(r, -5, 6);
    const b = r.int(-9, 9);
    const c = r.int(-9, 9);
    const e = r.int(-9, 9);
    const f = r.int(-9, 9);
    if (type === 0) {
      const ans = frac(a, d);
      const wrong = [
        "0",
        "∞",
        frac(d, a),
        ...(e !== 0 ? [frac(b, e)] : []),
        ...(f !== 0 ? [frac(c, f)] : []),
      ];
      return textItem(
        `Find the limit of (${quad(a, b, c)})/(${quad(d, e, f)}) as x → ∞.`,
        ans,
        wrong,
        `Divide the top and bottom by x². Every term except the leading ones goes to 0, leaving ${n(a)}/${n(d)} = ${ans}.`,
      );
    }
    if (type === 1) {
      return textItem(
        `Find the limit of (${lin(a, b)})/(${quad(d, e, f)}) as x → ∞.`,
        "0",
        [frac(a, d), "∞", "1", ...(f !== 0 ? [frac(b, f)] : [])],
        "The denominator has the higher degree, so the fraction gets closer and closer to 0.",
      );
    }
    const up = a * d > 0;
    return textItem(
      `Find the limit of (${quad(a, b, c)})/(${lin(d, e)}) as x → ∞.`,
      up ? "∞ (it grows without bound)" : "−∞ (it decreases without bound)",
      [up ? "−∞ (it decreases without bound)" : "∞ (it grows without bound)", frac(a, d), "0"],
      `The numerator has the higher degree, so the fraction behaves like (${n(a)}/${n(d)})x, which goes to ${up ? "∞" : "−∞"}.`,
    );
  }),
  gen("trig-limit", (r) => {
    const k = r.int(2, 9);
    const m = r.int(2, 9);
    const type = r.int(0, 3);
    if (type === 0) {
      return textItem(
        `Find the limit of sin(${k}x)/x as x → 0.`,
        n(k),
        ["1", "0", frac(1, k), "It does not exist"],
        `sin(${k}x)/x = ${k} × sin(${k}x)/(${k}x), and sin u/u → 1 as u → 0, so the limit is ${k}.`,
      );
    }
    if (type === 1) {
      if (k === m) return null;
      return textItem(
        `Find the limit of sin(${k}x)/sin(${m}x) as x → 0.`,
        frac(k, m),
        [frac(m, k), "1", "0", n(k * m)],
        `sin(${k}x)/sin(${m}x) = [${k} × sin(${k}x)/(${k}x)] ÷ [${m} × sin(${m}x)/(${m}x)] → ${k}/${m} = ${frac(k, m)}.`,
      );
    }
    if (type === 2) {
      return textItem(
        `Find the limit of tan(${k}x)/x as x → 0.`,
        n(k),
        ["1", "0", frac(1, k), "∞"],
        `tan(${k}x)/x = ${k} × [sin(${k}x)/(${k}x)] × [1/cos(${k}x)] → ${k} × 1 × 1 = ${k}.`,
      );
    }
    return textItem(
      `Find the limit of (1 − cos(${k}x))/x² as x → 0.`,
      frac(k * k, 2),
      [frac(k, 2), n(k * k), "0", "1"],
      `Using 1 − cos u ≈ u²/2 for small u: (1 − cos(${k}x))/x² → (${k}x)²/(2x²) = ${frac(k * k, 2)}.`,
    );
  }),
  gen("continuity", (r) => {
    const c = nonZero(r, -3, 4);
    const k = nonZero(r, -5, 5);
    const b = r.int(-9, 9);
    const t = k * c + b - c * c;
    const left = `kx${b === 0 ? "" : ` ${signed(b)}`}`;
    const right = poly([
      [1, 2],
      [t, 0],
    ]);
    const meet = c * c + t;
    return numItem({
      q: `f(x) = ${left} for x < ${n(c)}, and f(x) = ${right} for x ≥ ${n(c)}. For which value of k is f continuous at x = ${n(c)}?`,
      ans: k,
      wrong: [(meet + b) / c, meet - b, -k, meet / c],
      why: `The two pieces must meet at x = ${n(c)}: ${paren(c)}k ${signed(b)} = ${paren(c)}² ${signed(t)} = ${n(meet)}, so k = ${n(k)}.`,
    });
  }),
  gen("limit-root", (r) => {
    const a = r.int(1, 7);
    const a2 = a * a;
    if (r.next() < 0.5) {
      return fracItem({
        q: `Find the limit of (√(x + ${a2}) − ${a})/x as x → 0.`,
        ans: [1, 2 * a],
        wrong: [
          [1, a],
          [2 * a, 1],
          [0, 1],
          [1, 4 * a],
        ],
        why: `Multiply the top and bottom by √(x + ${a2}) + ${a}. The top becomes x, so the expression is 1/(√(x + ${a2}) + ${a}) → 1/${2 * a}.`,
      });
    }
    return fracItem({
      q: `Find the limit of (√x − ${a})/(x − ${a2}) as x → ${a2}.`,
      ans: [1, 2 * a],
      wrong: [
        [1, a],
        [2 * a, 1],
        [0, 1],
        [1, a2],
      ],
      why: `x − ${a2} = (√x − ${a})(√x + ${a}), so the expression is 1/(√x + ${a}) → 1/${2 * a}.`,
    });
  }),
  gen("limit-e", (r) => {
    const k = r.int(2, 6);
    const ans = `e${sup(k)}`;
    const wrong = ["1", "e", "∞", `e^(1/${k})`, n(k)];
    if (r.next() < 0.5) {
      return textItem(
        `Find the limit of (1 + ${k}/x)ˣ as x → ∞.`,
        ans,
        wrong,
        `(1 + ${k}/x)ˣ = [(1 + ${k}/x)^(x/${k})]${sup(k)}, and the inner part → e, so the limit is e${sup(k)}.`,
      );
    }
    return textItem(
      `Find the limit of (1 + ${k}x)^(1/x) as x → 0.`,
      ans,
      wrong,
      `(1 + ${k}x)^(1/x) = [(1 + ${k}x)^(1/(${k}x))]${sup(k)}, and the inner part → e, so the limit is e${sup(k)}.`,
    );
  }),
  gen("one-sided", (r) => {
    const c = r.int(-3, 4);
    const p = r.int(-6, 6);
    const m = nonZero(r, -4, 4);
    const leftValue = c + p;
    const rightValue = m * c;
    const def = `f(x) = ${lin(1, p)} for x < ${n(c)}, and f(x) = ${term(m, 1)} for x ≥ ${n(c)}.`;
    const side = r.int(0, 2);
    if (side === 2) {
      const exists = leftValue === rightValue;
      return textItem(
        `${def} What is the limit of f(x) as x → ${n(c)}?`,
        exists ? n(leftValue) : "It does not exist",
        [
          ...(exists ? ["It does not exist"] : [n(leftValue), n(rightValue)]),
          "0",
          n(leftValue + rightValue),
          n(c),
        ],
        exists
          ? `Both one-sided limits equal ${n(leftValue)}, so the limit is ${n(leftValue)}.`
          : `From the left f(x) → ${n(leftValue)}, from the right f(x) → ${n(rightValue)}. They differ, so the limit does not exist.`,
      );
    }
    const fromLeft = side === 0;
    return numItem({
      q: `${def} What is the limit of f(x) as x approaches ${n(c)} from the ${fromLeft ? "left" : "right"}?`,
      ans: fromLeft ? leftValue : rightValue,
      wrong: [fromLeft ? rightValue : leftValue, leftValue + rightValue, c, p],
      why: fromLeft
        ? `For x < ${n(c)}, f(x) = ${lin(1, p)} → ${n(c)} ${signed(p)} = ${n(leftValue)}.`
        : `For x ≥ ${n(c)}, f(x) = ${term(m, 1)} → ${n(m)} × ${paren(c)} = ${n(rightValue)}.`,
    });
  }),
];

/* ───────────────────────── ch-3 Derivatives ───────────────────────── */

const derivativesFacts: FactRow[] = [
  [
    "the derivative of f at a",
    "the limit of [f(a + h) − f(a)]/h as h → 0, the instantaneous rate of change of f at a",
  ],
  [
    "the slope of the tangent line",
    "the geometric meaning of f′(a): how steep the curve y = f(x) is at x = a",
  ],
  ["a differentiable function", "a function whose derivative exists at every point of its domain"],
  ["the power rule", "the rule that the derivative of xⁿ is nxⁿ⁻¹"],
  ["the product rule", "the rule that the derivative of f(x)g(x) is f′(x)g(x) + f(x)g′(x)"],
  [
    "the quotient rule",
    "the rule that the derivative of f(x)/g(x) is [f′(x)g(x) − f(x)g′(x)]/[g(x)]²",
  ],
  ["the chain rule", "the rule that the derivative of f(g(x)) is f′(g(x)) · g′(x)"],
  [
    "implicit differentiation",
    "differentiating both sides of an equation in x and y with respect to x, treating y as a function of x",
    "Finding dy/dx for x² + y² = 25 without first solving for y.",
  ],
  [
    "the second derivative",
    "the derivative of the derivative, which measures how the slope itself changes",
  ],
  ["the constant rule", "the rule that the derivative of any constant is zero"],
  [
    "the instantaneous rate of change",
    "how fast a quantity is changing at one exact moment, given by the derivative",
    "A car's speedometer reading at one moment.",
  ],
  [
    "differentiability implies continuity",
    "the fact that a function with a derivative at a point must be continuous at that point",
  ],
];

const derivativesGens: Generator[] = [
  gen("power-rule", (r) => {
    const a = nonZero(r, -9, 9);
    if (r.next() < 0.7) {
      const p = r.int(2, 9);
      const ans = term(a * p, p - 1);
      return textItem(
        `What is the derivative of f(x) = ${term(a, p)}?`,
        ans,
        [
          term(a, p - 1),
          term(a * p, p),
          term(p, p - 1),
          term(a * (p - 1), p - 1),
          term(a * p, p + 1),
        ],
        `Power rule: d/dx (axⁿ) = naxⁿ⁻¹, so f′(x) = ${p} × ${a < 0 ? `(${term(a, p - 1)})` : term(a, p - 1)} = ${ans}.`,
      );
    }
    const p = r.int(1, 4);
    const over = (c: number, e: number) => `${n(c)}/x${e === 1 ? "" : sup(e)}`;
    const ans = over(-a * p, p + 1);
    return textItem(
      `What is the derivative of f(x) = ${over(a, p)}?`,
      ans,
      [over(a * p, p + 1), over(-a * p, p - 1 || 1), over(-a, p + 1), over(a * p, p - 1 || 1)],
      `Write f(x) = ${n(a)}x${sup(-p)}. Then f′(x) = ${n(-p)} × ${paren(a)}x${sup(-p - 1)} = ${ans}.`,
    );
  }),
  gen("derivative-value", (r) => {
    const a = nonZero(r, -3, 3);
    const b = r.int(-6, 6);
    const c = r.int(-9, 9);
    const d = r.int(-9, 9);
    const k = r.int(-3, 3);
    const ans = 3 * a * k * k + 2 * b * k + c;
    return numItem({
      q: `If f(x) = ${poly([
        [a, 3],
        [b, 2],
        [c, 1],
        [d, 0],
      ])}, what is f′(${n(k)})?`,
      ans,
      wrong: [
        a * k ** 3 + b * k * k + c * k + d,
        ans + d,
        a * k * k + b * k + c,
        3 * a * k + 2 * b + c,
      ],
      why: `f′(x) = ${quad(3 * a, 2 * b, c)}, so f′(${n(k)}) = ${n(ans)}.`,
    });
  }),
  gen("product-rule", (r) => {
    const a = nonZero(r, -5, 5);
    const b = r.int(-9, 9);
    const c = nonZero(r, -5, 5);
    const d = r.int(-9, 9);
    const k = r.int(-4, 4);
    if (r.next() < 0.5) {
      const ans = a * (c * k + d) + c * (a * k + b);
      return numItem({
        q: `If f(x) = (${lin(a, b)})(${lin(c, d)}), what is f′(${n(k)})?`,
        ans,
        wrong: [a * c, a * (c * k + d), c * (a * k + b), a * (c * k + d) - c * (a * k + b)],
        why: `Product rule: f′(x) = ${times(a, lin(c, d))} + ${times(c, lin(a, b))}. At x = ${n(k)}: ${n(a)} × ${paren(c * k + d)} + ${n(c)} × ${paren(a * k + b)} = ${n(ans)}.`,
      });
    }
    const ans = 2 * a * k * (c * k + d) + c * (a * k * k + b);
    return numItem({
      q: `If f(x) = (${poly([
        [a, 2],
        [b, 0],
      ])})(${lin(c, d)}), what is f′(${n(k)})?`,
      ans,
      wrong: [
        2 * a * k * c,
        2 * a * k * (c * k + d),
        c * (a * k * k + b),
        2 * a * k * (c * k + d) - c * (a * k * k + b),
      ],
      why: `Product rule: f′(x) = ${term(2 * a, 1)}(${lin(c, d)}) + ${times(
        c,
        poly([
          [a, 2],
          [b, 0],
        ]),
      )}. At x = ${n(k)}: ${n(2 * a * k)} × ${paren(c * k + d)} + ${n(c)} × ${paren(a * k * k + b)} = ${n(ans)}.`,
    });
  }),
  gen("quotient-rule", (r) => {
    const a = nonZero(r, -5, 5);
    const b = r.int(-9, 9);
    const c = nonZero(r, -5, 5);
    const d = r.int(-9, 9);
    const k = r.int(-3, 3);
    const den = c * k + d;
    const top = a * d - b * c;
    if (den === 0 || top === 0) return null;
    return fracItem({
      q: `If f(x) = (${lin(a, b)})/(${lin(c, d)}), what is f′(${n(k)})?`,
      ans: [top, den * den],
      wrong: [
        [-top, den * den],
        [top, den],
        [a, c],
      ],
      why: `Quotient rule: f′(x) = [${n(a)}(${lin(c, d)}) − ${n(c)}(${lin(a, b)})]/(${lin(c, d)})² = ${n(top)}/(${lin(c, d)})². At x = ${n(k)}: ${n(top)}/${n(den * den)} = ${frac(top, den * den)}.`,
    });
  }),
  gen("chain-rule", (r) => {
    const a = nonZero(r, -5, 5);
    const b = nonZero(r, -9, 9);
    const p = r.int(2, 7);
    const inner = lin(a, b);
    const power = (c: number, e: number) => {
      const head = c === 1 ? "" : c === -1 ? MINUS : n(c);
      return `${head}(${inner})${e === 1 ? "" : sup(e)}`;
    };
    const ans = power(p * a, p - 1);
    return textItem(
      `What is the derivative of f(x) = (${inner})${sup(p)}?`,
      ans,
      [power(p, p - 1), power(p * a, p), power(a, p - 1), power(p * a * a, p - 1)],
      `Chain rule: f′(x) = ${p}(${inner})${p - 1 === 1 ? "" : sup(p - 1)} × ${paren(a)} = ${ans}.`,
    );
  }),
  pairGen(
    "standard-derivatives",
    [
      ["sin x", "cos x"],
      ["cos x", "−sin x"],
      ["tan x", "sec²x"],
      ["eˣ", "eˣ"],
      ["ln x", "1/x"],
      ["√x", "1/(2√x)"],
      ["sec x", "sec x tan x"],
      ["cot x", "−csc²x"],
      ["2ˣ", "2ˣ ln 2"],
      ["arcsin x", "1/√(1 − x²)"],
      ["arctan x", "1/(1 + x²)"],
      ["csc x", "−csc x cot x"],
    ],
    {
      ask: (f) => `What is the derivative of ${f}?`,
      askReverse: (d) => `Which function has the derivative ${d}?`,
      explain: (f, d) => `d/dx (${f}) = ${d}.`,
    },
  ),
  gen("chain-special", (r) => {
    const k = r.int(2, 9);
    const type = r.int(0, 4);
    if (type === 0) {
      return textItem(
        `What is the derivative of sin(${k}x)?`,
        `${k} cos(${k}x)`,
        [`cos(${k}x)`, `${MINUS}${k} cos(${k}x)`, `${k} sin(${k}x)`, `(1/${k}) cos(${k}x)`],
        `Chain rule: d/dx sin(${k}x) = cos(${k}x) × ${k} = ${k} cos(${k}x).`,
      );
    }
    if (type === 1) {
      return textItem(
        `What is the derivative of cos(${k}x)?`,
        `${MINUS}${k} sin(${k}x)`,
        [`${k} sin(${k}x)`, `${MINUS}sin(${k}x)`, `${MINUS}(1/${k}) sin(${k}x)`, `${k} cos(${k}x)`],
        `Chain rule: d/dx cos(${k}x) = −sin(${k}x) × ${k} = −${k} sin(${k}x).`,
      );
    }
    if (type === 2) {
      return textItem(
        `What is the derivative of e${sup(k)}ˣ?`,
        `${k}e${sup(k)}ˣ`,
        [`e${sup(k)}ˣ`, `(1/${k})e${sup(k)}ˣ`, `${k}x e${sup(k - 1)}ˣ`, `e${sup(k - 1)}ˣ`],
        `Chain rule: d/dx e^(${k}x) = e^(${k}x) × ${k} = ${k}e${sup(k)}ˣ.`,
      );
    }
    if (type === 3) {
      return textItem(
        `What is the derivative of ln(${k}x)?`,
        "1/x",
        [`${k}/x`, `1/(${k}x)`, `ln ${k}`, `${k} ln x`],
        `d/dx ln(${k}x) = (1/(${k}x)) × ${k} = 1/x. (Also, ln(${k}x) = ln ${k} + ln x, and ln ${k} is a constant.)`,
      );
    }
    return textItem(
      `What is the derivative of (sin x)${sup(k)}?`,
      `${k} sin${sup(k - 1)}x cos x`,
      [
        `${k} sin${sup(k - 1)}x`,
        `${k} cos${sup(k - 1)}x`,
        `cos${sup(k)}x`,
        `${MINUS}${k} sin${sup(k - 1)}x cos x`,
      ],
      `Chain rule: d/dx (sin x)${sup(k)} = ${k}(sin x)${sup(k - 1)} × cos x.`,
    );
  }),
  gen("tangent-line", (r) => {
    const a = nonZero(r, -3, 3);
    const b = r.int(-6, 6);
    const c = r.int(-9, 9);
    const k = r.int(-3, 3);
    const m = 2 * a * k + b;
    const y0 = a * k * k + b * k + c;
    const icpt = y0 - m * k;
    const eq = (mm: number, cc: number) => `y = ${lin(mm, cc)}`;
    return textItem(
      `Which is the equation of the tangent to y = ${quad(a, b, c)} at x = ${n(k)}?`,
      eq(m, icpt),
      [eq(m, y0), eq(m, y0 + m * k), eq(2 * a * k, y0 - 2 * a * k * k), eq(m, c), eq(y0, icpt)],
      `Slope = f′(${n(k)}) = ${n(m)} and the point is (${n(k)}, ${n(y0)}). y − ${paren(y0)} = ${n(m)}(x − ${paren(k)}), so ${eq(m, icpt)}.`,
    );
  }),
  gen("second-derivative", (r) => {
    const a = nonZero(r, -4, 4);
    const b = r.int(-6, 6);
    const c = r.int(-9, 9);
    const d = r.int(-9, 9);
    const k = r.int(-3, 3);
    const ans = 6 * a * k + 2 * b;
    return numItem({
      q: `If f(x) = ${poly([
        [a, 3],
        [b, 2],
        [c, 1],
        [d, 0],
      ])}, what is f″(${n(k)})?`,
      ans,
      wrong: [
        3 * a * k * k + 2 * b * k + c,
        6 * a * k + b,
        3 * a * k + 2 * b,
        6 * a * k * k + 2 * b,
      ],
      why: `f′(x) = ${quad(3 * a, 2 * b, c)} and f″(x) = ${lin(6 * a, 2 * b)}, so f″(${n(k)}) = ${n(ans)}.`,
    });
  }),
  gen("implicit", (r) => {
    const [p, q, h] = r.pick([
      [3, 4, 5],
      [5, 12, 13],
      [6, 8, 10],
      [8, 15, 17],
      [7, 24, 25],
    ] as const);
    const swap = r.next() < 0.5;
    const x0 = (swap ? q : p) * (r.next() < 0.5 ? -1 : 1);
    const y0 = (swap ? p : q) * (r.next() < 0.5 ? -1 : 1);
    return fracItem({
      q: `For the circle x² + y² = ${h * h}, what is dy/dx at the point (${n(x0)}, ${n(y0)})?`,
      ans: [-x0, y0],
      wrong: [
        [x0, y0],
        [-y0, x0],
        [y0, x0],
      ],
      why: `Differentiate both sides: 2x + 2y(dy/dx) = 0, so dy/dx = −x/y = −(${n(x0)}) ÷ ${paren(y0)} = ${frac(-x0, y0)}.`,
    });
  }),
  gen("velocity", (r) => {
    const a = r.int(1, 5);
    const b = r.int(-10, 10);
    const c = r.int(0, 20);
    const t = r.int(1, 6);
    const v = 2 * a * t + b;
    return numItem({
      q: `A particle moves along a line so that its position after t seconds is s(t) = ${quad(a, b, c, "t")} metres. What is its velocity at t = ${t} s?`,
      ans: v,
      unit: "m/s",
      wrong: [a * t * t + b * t + c, a * t + b, 2 * a + b, 2 * a * t],
      why: `v(t) = s′(t) = ${lin(2 * a, b, "t")}, so v(${t}) = ${n(v)} m/s.`,
    });
  }),
  gen("definition", (r) => {
    const c = nonZero(r, -5, 6);
    const a = nonZero(r, -4, 5);
    return numItem({
      q: `For f(x) = ${term(c, 2)}, evaluate the limit of [f(${n(a)} + h) − f(${n(a)})]/h as h → 0.`,
      ans: 2 * c * a,
      wrong: [c * a * a, c * a, 2 * a, 0],
      why: `[${n(c)}(${n(a)} + h)² − ${n(c)} × ${paren(a)}²]/h = ${n(c)}(${n(2 * a)}h + h²)/h = ${n(c)}(${n(2 * a)} + h) → ${n(2 * c * a)}. This limit is f′(${n(a)}).`,
    });
  }),
];

/* ───────────────────────── ch-4 Applications of Derivatives ───────────────────────── */

const applicationsFacts: FactRow[] = [
  ["a critical point", "a point in the domain where f′(x) = 0 or f′(x) does not exist"],
  [
    "a local maximum",
    "a point where the function value is greater than or equal to all nearby values",
    "The top of a hill on the graph of f.",
  ],
  [
    "the first derivative test",
    "a test that classifies a critical point by how the sign of f′ changes as x passes through it",
  ],
  [
    "the second derivative test",
    "a test stating that if f′(c) = 0 and f″(c) > 0 then f has a local minimum at c, and if f″(c) < 0 a local maximum",
  ],
  [
    "a point of inflection",
    "a point where the graph changes from concave up to concave down or the other way round",
    "The graph of y = x³ at the origin.",
  ],
  ["concave up", "describes a graph that bends upwards like a cup, where f″(x) > 0"],
  [
    "Rolle's theorem",
    "if f is continuous on [a, b], differentiable on (a, b) and f(a) = f(b), then f′(c) = 0 for some c between a and b",
  ],
  [
    "the mean value theorem",
    "if f is continuous on [a, b] and differentiable on (a, b), then f′(c) = [f(b) − f(a)]/(b − a) for some c between a and b",
    "A car travels 120 km in 2 hours, so at some moment its speedometer showed exactly 60 km/h.",
  ],
  [
    "L'Hôpital's rule",
    "a rule for 0/0 or ∞/∞ limits: the limit of f/g equals the limit of f′/g′ when that limit exists",
  ],
  [
    "related rates",
    "problems that find how fast one quantity changes from how fast a linked quantity changes",
    "Finding how fast the area of a ripple grows from how fast its radius grows.",
  ],
  [
    "optimization",
    "using derivatives to find the largest or smallest possible value of a quantity",
    "Finding the dimensions of a fence that encloses the greatest area.",
  ],
  [
    "linear approximation",
    "estimating f(x) near a point a by the tangent line f(a) + f′(a)(x − a)",
  ],
  ["Newton's method", "an iterative way to approximate a root using xₙ₊₁ = xₙ − f(xₙ)/f′(xₙ)"],
  [
    "an absolute maximum",
    "the largest value a function takes on its whole domain or on a given interval",
  ],
  ["marginal cost", "the derivative of total cost, roughly the cost of producing one more unit"],
];

const applicationsGens: Generator[] = [
  gen("critical-points", (r) => {
    const p = r.int(1, 5);
    const c = r.int(-9, 9);
    const f = poly([
      [1, 3],
      [-3 * p * p, 1],
      [c, 0],
    ]);
    if (r.next() < 0.5) {
      return textItem(
        `At which x-values does f(x) = ${f} have critical points?`,
        `x = ${MINUS}${p} and x = ${p}`,
        [
          `x = 0 and x = ${p}`,
          `x = ${MINUS}${p * p} and x = ${p * p}`,
          `x = ${p} only`,
          `x = ${MINUS}${3 * p} and x = ${3 * p}`,
        ],
        `f′(x) = 3x² − ${3 * p * p} = 0 gives x² = ${p * p}, so x = ±${p}.`,
      );
    }
    const max = 2 * p ** 3 + c;
    return numItem({
      q: `What is the local maximum value of f(x) = ${f}?`,
      ans: max,
      wrong: [-2 * p ** 3 + c, c, 2 * p ** 3, -p],
      why: `f′(x) = 3x² − ${3 * p * p} = 0 at x = ±${p}. f″(−${p}) = ${-6 * p} < 0, so the maximum is at x = −${p}: f(−${p}) = ${n(max)}.`,
    });
  }),
  gen("quadratic-extreme", (r) => {
    const a = nonZero(r, -3, 3);
    const h = nonZero(r, -5, 5);
    const k = r.int(-12, 12);
    const b = -2 * a * h;
    const c = a * h * h + k;
    const kind = a > 0 ? "minimum" : "maximum";
    return numItem({
      q: `What is the ${kind} value of f(x) = ${quad(a, b, c)}?`,
      ans: k,
      wrong: [h, c, -k, k + a],
      why: `f′(x) = ${lin(2 * a, b)} = 0 at x = ${n(h)}. Since f″ = ${n(2 * a)} ${a > 0 ? "> 0, it is a minimum" : "< 0, it is a maximum"}: f(${n(h)}) = ${n(k)}.`,
    });
  }),
  gen("monotonic", (r) => {
    const a = nonZero(r, -3, 3);
    const h = nonZero(r, -6, 6);
    const c = r.int(-9, 9);
    const b = -2 * a * h;
    const inc = a > 0 ? `x > ${n(h)}` : `x < ${n(h)}`;
    const dec = a > 0 ? `x < ${n(h)}` : `x > ${n(h)}`;
    const askInc = r.next() < 0.5;
    return textItem(
      `On which interval is f(x) = ${quad(a, b, c)} ${askInc ? "increasing" : "decreasing"}?`,
      askInc ? inc : dec,
      [askInc ? dec : inc, `x > ${n(-h)}`, `x < ${n(-h)}`, "all real x"],
      `f′(x) = ${lin(2 * a, b)} is positive for ${inc} (increasing) and negative for ${dec} (decreasing).`,
    );
  }),
  gen("optimisation", (r) => {
    const type = r.int(0, 2);
    const k = r.int(5, 30);
    if (type === 0) {
      const P = 4 * k;
      return numItem({
        q: `A farmer has ${P} m of fencing to enclose a rectangular field. What is the largest area that can be enclosed?`,
        ans: k * k,
        unit: "m²",
        wrong: [(P * P) / 8, (P / 2) ** 2, P * k, 2 * k * k],
        why: `With sides x and ${P / 2} − x, A = x(${P / 2} − x) and A′ = ${P / 2} − 2x = 0 at x = ${k}. The best shape is a ${k} m square: area ${n(k * k)} m².`,
      });
    }
    if (type === 1) {
      const L = 4 * k;
      return numItem({
        q: `A rectangular plot beside a straight river is fenced on three sides (no fence along the river) with ${L} m of fencing. What is the largest possible area?`,
        ans: 2 * k * k,
        unit: "m²",
        wrong: [k * k, (L / 3) ** 2, (L * L) / 4, 4 * k * k],
        why: `With two sides x and one side ${L} − 2x, A = x(${L} − 2x), A′ = ${L} − 4x = 0 at x = ${k}. Area = ${k} × ${2 * k} = ${n(2 * k * k)} m².`,
      });
    }
    const S = 2 * k;
    return numItem({
      q: `Two positive numbers add up to ${S}. What is the largest possible value of their product?`,
      ans: k * k,
      wrong: [(S * S) / 2, S, k * (k + 1) + 1, 2 * k * k],
      why: `With x and ${S} − x, P = x(${S} − x) and P′ = ${S} − 2x = 0 at x = ${k}. The maximum product is ${k} × ${k} = ${n(k * k)}.`,
    });
  }),
  gen("related-rates", (r) => {
    const type = r.int(0, 3);
    const R = r.int(2, 15);
    const v = r.int(1, 5);
    if (type === 0) {
      return textItem(
        `The radius of a circular ripple grows at ${v} cm/s. How fast is its area growing when the radius is ${R} cm?`,
        `${pi(2 * R * v)} cm²/s`,
        [
          `${pi(R * R * v)} cm²/s`,
          `${pi(2 * R)} cm²/s`,
          `${pi(R * v)} cm²/s`,
          `${pi(2 * v)} cm²/s`,
        ],
        `A = πr², so dA/dt = 2πr × dr/dt = 2π × ${R} × ${v} = ${pi(2 * R * v)} cm²/s.`,
      );
    }
    if (type === 1) {
      return textItem(
        `A spherical balloon's radius grows at ${v} cm/s. How fast is its volume growing when the radius is ${R} cm?`,
        `${pi(4 * R * R * v)} cm³/s`,
        [
          `${pi(4 * R * v)} cm³/s`,
          `${pi(R * R * v)} cm³/s`,
          `${pi(4 * R * R)} cm³/s`,
          `${pi(R ** 3 * v)} cm³/s`,
        ],
        `V = (4/3)πr³, so dV/dt = 4πr² × dr/dt = 4π × ${R}² × ${v} = ${pi(4 * R * R * v)} cm³/s.`,
      );
    }
    if (type === 2) {
      return numItem({
        q: `The side of a square grows at ${v} cm/s. How fast is its area growing when the side is ${R} cm?`,
        ans: 2 * R * v,
        unit: "cm²/s",
        wrong: [R * R * v, 2 * R, R * v, 4 * R * v],
        why: `A = s², so dA/dt = 2s × ds/dt = 2 × ${R} × ${v} = ${2 * R * v} cm²/s.`,
      });
    }
    const m = r.int(1, 3);
    const x = 3 * m;
    const y = 4 * m;
    const L = 5 * m;
    return fracItem({
      q: `A ${L} m ladder leans against a wall. Its foot slides away from the wall at ${v} m/s. How fast is the top sliding down when the foot is ${x} m from the wall?`,
      ans: [3 * v, 4],
      wrap: (f) => `${f} m/s`,
      wrong: [
        [4 * v, 3],
        [v, 1],
        [3 * v, 5],
      ],
      why: `x² + y² = ${L * L}, so 2x(dx/dt) + 2y(dy/dt) = 0. When x = ${x}, y = ${y}: dy/dt = −(${x}/${y}) × ${v} = −${frac(3 * v, 4)}, so the top slides down at ${frac(3 * v, 4)} m/s.`,
    });
  }),
  gen("motion", (r) => {
    const k = r.int(1, 4);
    const a = 3 * k;
    const b = r.int(1, 20);
    const t = r.int(1, 6);
    const acc = 6 * t - 2 * a;
    if (r.next() < 0.5) {
      return numItem({
        q: `A particle's position is s(t) = ${poly(
          [
            [1, 3],
            [-a, 2],
            [b, 1],
          ],
          "t",
        )} metres after t seconds. What is its acceleration at t = ${t} s?`,
        ans: acc,
        unit: "m/s²",
        wrong: [3 * t * t - 2 * a * t + b, 6 * t, 6 * t - a, 3 * t - 2 * a],
        why: `v(t) = ${quad(3, -2 * a, b, "t")} and a(t) = ${lin(6, -2 * a, "t")}, so a(${t}) = ${n(acc)} m/s².`,
      });
    }
    return numItem({
      q: `A particle's position is s(t) = ${poly(
        [
          [1, 3],
          [-a, 2],
          [b, 1],
        ],
        "t",
      )} metres after t seconds. At what time is its acceleration zero?`,
      ans: k,
      unit: "s",
      wrong: [2 * k, a, k + 1, a / 2],
      why: `a(t) = s″(t) = ${lin(6, -2 * a, "t")} = 0 when t = ${2 * a}/6 = ${k} s.`,
    });
  }),
  gen("linear-approximation", (r) => {
    const a = r.int(2, 12);
    const d = r.pick([0.1, 0.2, 0.3, 0.4, -0.1, -0.2, -0.3]);
    const x = a * a + d;
    const approx = a + d / (2 * a);
    // Exact when the decimal ends within five places (12 + 0.3 ÷ 24 = 12.0125), else 4 places.
    const ends = (v: number) => Math.abs(v * 1e5 - Math.round(v * 1e5)) < 1e-6;
    const show = (v: number) => (ends(v) ? exact(v) : fixed(v, 4));
    return numItem({
      q: `Use a linear approximation at x = ${a * a} to estimate √${num(x, 5)}.`,
      ans: approx,
      format: show,
      wrong: [a + d / a, a + d, a + (2 * d) / a, a - d / (2 * a)],
      why: `L(x) = √${a * a} + (x − ${a * a}) ÷ (2√${a * a}) = ${a} + ${num(d)} ÷ ${2 * a} ${ends(approx) ? "=" : "≈"} ${show(approx)}.`,
    });
  }),
  gen("lhopital", (r) => {
    const k = r.int(2, 9);
    const m = r.int(2, 9);
    const type = r.int(0, 4);
    if (type === 0) {
      return textItem(
        `Find the limit of (e${sup(k)}ˣ − 1)/x as x → 0.`,
        n(k),
        ["1", "0", frac(1, k), "∞"],
        `It is 0/0, so use L'Hôpital's rule: the limit of ${k}e${sup(k)}ˣ/1 as x → 0 is ${k}.`,
      );
    }
    if (type === 1) {
      return textItem(
        `Find the limit of ln(1 + ${k}x)/x as x → 0.`,
        n(k),
        ["1", "0", frac(1, k), "∞"],
        `It is 0/0, so use L'Hôpital's rule: [${k}/(1 + ${k}x)]/1 → ${k}.`,
      );
    }
    if (type === 2) {
      if (k === m) return null;
      return textItem(
        `Find the limit of (e${sup(k)}ˣ − 1)/(e${sup(m)}ˣ − 1) as x → 0.`,
        frac(k, m),
        [frac(m, k), "1", "0", n(k * m)],
        `It is 0/0. L'Hôpital: ${k}e${sup(k)}ˣ/(${m}e${sup(m)}ˣ) → ${k}/${m} = ${frac(k, m)}.`,
      );
    }
    if (type === 3) {
      return textItem(
        `Find the limit of (x${sup(k)} − 1)/(x − 1) as x → 1.`,
        n(k),
        ["1", "0", n(k - 1), "It does not exist"],
        `It is 0/0. L'Hôpital: ${k}x${sup(k - 1)}/1 → ${k} at x = 1.`,
      );
    }
    return textItem(
      `Find the limit of x${sup(k)}/eˣ as x → ∞.`,
      "0",
      ["∞", "1", n(k), `${k}!`],
      `It is ∞/∞. Applying L'Hôpital's rule ${k} times gives ${k}!/eˣ, which goes to 0: exponentials grow faster than any power.`,
    );
  }),
  gen("mean-value", (r) => {
    const a = r.int(-4, 3);
    const b = a + r.int(1, 6);
    const c = nonZero(r, -3, 3);
    const slope = c * (a + b);
    return fracItem({
      q: `For f(x) = ${term(c, 2)} on [${n(a)}, ${n(b)}], find the value of c guaranteed by the mean value theorem.`,
      ans: [a + b, 2],
      wrong: [
        [b - a, 2],
        [a + b, 1],
        [b, 1],
        [a * b, 2],
      ],
      why: `Average slope = [f(${n(b)}) − f(${n(a)})] ÷ (${n(b)} − ${paren(a)}) = ${n(slope)}. f′(c) = ${n(2 * c)}c = ${n(slope)} gives c = ${frac(a + b, 2)}.`,
    });
  }),
  gen("inflection", (r) => {
    const h = r.int(-4, 4);
    const a = nonZero(r, -2, 3);
    const c = r.int(-9, 9);
    const d = r.int(-9, 9);
    return numItem({
      q: `At what x-value does f(x) = ${poly([
        [a, 3],
        [-3 * a * h, 2],
        [c, 1],
        [d, 0],
      ])} have a point of inflection?`,
      ans: h,
      wrong: [-h, 3 * h, 2 * h, h + 1],
      why: `f″(x) = ${lin(6 * a, -6 * a * h)} = 0 at x = ${n(h)}, and f″ changes sign there.`,
    });
  }),
  gen("marginal-cost", (r) => {
    const a = r.pick([0.5, 1, 2, 3]);
    const b = r.int(5, 40);
    const c = r.int(1, 9) * 100;
    const q = r.int(5, 50);
    const mc = 2 * a * q + b;
    return numItem({
      q: `A workshop's total cost of making q chairs is C(q) = ${quad(a, b, c, "q")} birr. What is the marginal cost when q = ${q}?`,
      ans: mc,
      unit: "birr per chair",
      wrong: [a * q * q + b * q + c, a * q + b, (a * q * q + b * q + c) / q, 2 * a * q],
      why: `C′(q) = ${lin(2 * a, b, "q")}, so C′(${q}) = ${n(mc)} birr per chair.`,
    });
  }),
  gen("newton-method", (r) => {
    const N = r.pick([2, 3, 5, 6, 7, 10, 11, 13, 17, 20]);
    const x0 = Math.round(Math.sqrt(N)) || 1;
    const x1 = (x0 + N / x0) / 2;
    const show = (v: number) => num(v, 4);
    return numItem({
      q: `Use one step of Newton's method on f(x) = x² − ${N}, starting from x₀ = ${x0}. What is x₁?`,
      ans: x1,
      format: show,
      wrong: [x0 - (x0 * x0 - N), (x0 + N) / 2, x0 + (x0 * x0 - N) / (2 * x0), Math.sqrt(N) + 1],
      why: `x₁ = x₀ − f(x₀)/f′(x₀) = ${x0} − (${x0 * x0} − ${N})/(2 × ${x0}) = ${show(x1)}.`,
    });
  }),
];

/* ───────────────────────── ch-5 Integration ───────────────────────── */

const integrationFacts: FactRow[] = [
  ["an antiderivative of f", "a function F whose derivative is f"],
  [
    "the indefinite integral",
    "the family of all antiderivatives of a function, written ∫ f(x) dx = F(x) + C",
  ],
  [
    "the definite integral",
    "the limit of Riemann sums over [a, b], which gives the signed area between the curve and the x-axis from a to b",
  ],
  [
    "the fundamental theorem of calculus",
    "the result that ∫ from a to b of f(x) dx = F(b) − F(a) whenever F′ = f",
  ],
  ["a Riemann sum", "a sum of areas of thin rectangles used to approximate the area under a curve"],
  [
    "the constant of integration",
    "the arbitrary constant C added to an antiderivative, because constants have zero derivative",
  ],
  [
    "integration by substitution",
    "a method that replaces part of the integrand with a new variable u, undoing the chain rule",
  ],
  [
    "integration by parts",
    "the method based on ∫ u dv = uv − ∫ v du, which undoes the product rule",
  ],
  [
    "the area between two curves",
    "the integral of (upper function − lower function) between the x-values where the curves meet",
  ],
  ["the average value of a function on [a, b]", "the integral of f over [a, b] divided by (b − a)"],
  [
    "an improper integral",
    "an integral with an infinite limit or an unbounded integrand, defined as a limit",
    "The integral of 1/x² from 1 to ∞ equals 1.",
  ],
  [
    "a volume of revolution",
    "the volume of the solid made when a region is rotated about an axis, found with discs or shells",
    "Rotating the region under y = √x from 0 to 4 about the x-axis gives a solid of volume 8π.",
  ],
];

const BY_PARTS: ReadonlyArray<readonly [string, string, string]> = [
  ["x eˣ", "(x − 1)eˣ + C", "u = x, dv = eˣ dx: x eˣ − ∫ eˣ dx = (x − 1)eˣ + C"],
  [
    "x cos x",
    "x sin x + cos x + C",
    "u = x, dv = cos x dx: x sin x − ∫ sin x dx = x sin x + cos x + C",
  ],
  [
    "x sin x",
    "−x cos x + sin x + C",
    "u = x, dv = sin x dx: −x cos x + ∫ cos x dx = −x cos x + sin x + C",
  ],
  ["ln x", "x ln x − x + C", "u = ln x, dv = dx: x ln x − ∫ x · (1/x) dx = x ln x − x + C"],
  [
    "x ln x",
    "(x²/2) ln x − x²/4 + C",
    "u = ln x, dv = x dx: (x²/2) ln x − ∫ (x/2) dx = (x²/2) ln x − x²/4 + C",
  ],
  ["x e⁻ˣ", "−(x + 1)e⁻ˣ + C", "u = x, dv = e⁻ˣ dx: −x e⁻ˣ + ∫ e⁻ˣ dx = −(x + 1)e⁻ˣ + C"],
];

const integrationGens: Generator[] = [
  gen("power-integral", (r) => {
    if (r.next() < 0.5) {
      const p = r.int(1, 7);
      const k = nonZero(r, -6, 6);
      const a = k * (p + 1);
      const ans = `${term(k, p + 1)} + C`;
      return textItem(
        `Find ∫ ${term(a, p)} dx.`,
        ans,
        [
          `${term(a * p, p - 1)} + C`,
          `${term(a, p + 1)} + C`,
          `${term(k, p)} + C`,
          `${term(a * (p + 1), p + 1)} + C`,
        ],
        `∫ xⁿ dx = xⁿ⁺¹/(n + 1) + C, so ∫ ${term(a, p)} dx = ${n(a)}x${sup(p + 1)}/${p + 1} + C = ${ans}.`,
      );
    }
    const A = nonZero(r, -4, 4);
    const B = nonZero(r, -5, 5);
    const c0 = nonZero(r, -9, 9);
    const integrand = quad(3 * A, 2 * B, c0);
    const ans = `${poly([
      [A, 3],
      [B, 2],
      [c0, 1],
    ])} + C`;
    return textItem(
      `Find ∫ (${integrand}) dx.`,
      ans,
      [
        `${poly([
          [3 * A, 3],
          [2 * B, 2],
          [c0, 1],
        ])} + C`,
        `${poly([
          [A, 3],
          [B, 2],
          [c0, 0],
        ])} + C`,
        `${lin(6 * A, 2 * B)} + C`,
      ],
      `Integrate term by term: ${n(3 * A)}x³/3 + ${paren(2 * B)}x²/2 + ${paren(c0)}x + C = ${ans}.`,
    );
  }),
  gen("definite-integral", (r) => {
    const a = r.int(-2, 2);
    const b = a + r.int(1, 4);
    const c2 = r.int(-3, 3);
    const c1 = r.int(-4, 4);
    const c0 = r.int(-5, 5);
    if (c2 === 0 && c1 === 0) return null;
    const F6 = (x: number) => 2 * c2 * x ** 3 + 3 * c1 * x * x + 6 * c0 * x;
    const ans6 = F6(b) - F6(a);
    const noDivide = c2 * (b ** 3 - a ** 3) + c1 * (b * b - a * a) + c0 * (b - a);
    return fracItem({
      q: `Evaluate the integral of (${quad(c2, c1, c0)}) from x = ${n(a)} to x = ${n(b)}.`,
      ans: [ans6, 6],
      wrong: [
        [F6(b), 6],
        [-ans6, 6],
        [noDivide, 1],
        [2 * c2 * (b - a), 1],
      ],
      why: `An antiderivative is F(x) = ${fracPoly([
        [c2, 3, 3],
        [c1, 2, 2],
        [c0, 1, 1],
      ])}. F(${n(b)}) − F(${n(a)}) = ${frac(F6(b), 6)} − (${frac(F6(a), 6)}) = ${frac(ans6, 6)}.`,
    });
  }),
  gen("area-between", (r) => {
    const k = r.int(1, 6);
    if (r.next() < 0.6) {
      return fracItem({
        q: `What is the area of the region enclosed by y = ${term(k, 1)} and y = x²?`,
        ans: [k ** 3, 6],
        wrap: (f) => `${f} square units`,
        wrong: [
          [k ** 3, 3],
          [k ** 3, 2],
          [k * k, 2],
          [k ** 3, 12],
        ],
        why: `The curves meet at x = 0 and x = ${k}. Area = integral of (${term(k, 1)} − x²) from 0 to ${k} = ${k}³/2 − ${k}³/3 = ${frac(k ** 3, 6)}.`,
      });
    }
    return fracItem({
      q: `What is the area under y = x² between x = 0 and x = ${k}?`,
      ans: [k ** 3, 3],
      wrap: (f) => `${f} square units`,
      wrong: [
        [k ** 3, 2],
        [k * k, 1],
        [2 * k, 1],
        [k ** 3, 6],
      ],
      why: `Area = integral of x² from 0 to ${k} = ${k}³/3 = ${frac(k ** 3, 3)}.`,
    });
  }),
  gen("substitution", (r) => {
    const p = r.int(2, 6);
    const b = nonZero(r, -5, 6);
    const inner = poly([
      [1, 2],
      [b, 0],
    ]);
    const ans = `(${inner})${sup(p + 1)}/${p + 1} + C`;
    return textItem(
      `Find ∫ 2x(${inner})${sup(p)} dx.`,
      ans,
      [
        `(${inner})${sup(p + 1)} + C`,
        `2x(${inner})${sup(p + 1)}/${p + 1} + C`,
        `(${inner})${sup(p + 1)}/${2 * (p + 1)} + C`,
        `${p}(${inner})${sup(p - 1)} + C`,
      ],
      `Let u = ${inner}, so du = 2x dx. Then ∫ u${sup(p)} du = u${sup(p + 1)}/${p + 1} + C = ${ans}.`,
    );
  }),
  pairGen(
    "standard-integrals",
    [
      ["cos x", "sin x + C"],
      ["sin x", "−cos x + C"],
      ["eˣ", "eˣ + C"],
      ["1/x", "ln|x| + C"],
      ["sec²x", "tan x + C"],
      ["1/(1 + x²)", "arctan x + C"],
      ["1/√(1 − x²)", "arcsin x + C"],
      ["sec x tan x", "sec x + C"],
      ["2ˣ", "2ˣ/ln 2 + C"],
    ],
    {
      ask: (f) => `Find ∫ ${f} dx.`,
      askReverse: (F) => `Which function has the antiderivative ${F}?`,
      explain: (f, F) =>
        `∫ ${f} dx = ${F}, because the derivative of ${F.replace(" + C", "")} is ${f}.`,
    },
  ),
  gen("ftc", (r) => {
    const a = r.int(-4, 4);
    const b = r.int(-6, 6);
    const k = r.int(-3, 4);
    const ans = k * k + a * k + b;
    return numItem({
      q: `If F(x) is the integral of (${quad(1, a, b, "t")}) dt from 0 to x, what is F′(${n(k)})?`,
      ans,
      wrong: [2 * k + a, k ** 3 / 3 + (a * k * k) / 2 + b * k, k * k + a * k, ans + 1],
      why: `By the fundamental theorem of calculus, F′(x) = ${quad(1, a, b)}, so F′(${n(k)}) = ${n(ans)}.`,
    });
  }),
  gen("average-value", (r) => {
    const k = r.int(1, 9);
    const c = r.int(1, 5);
    return fracItem({
      q: `What is the average value of f(x) = ${term(c, 2)} on [0, ${k}]?`,
      ans: [c * k * k, 3],
      wrong: [
        [c * k ** 3, 3],
        [c * k * k, 2],
        [c * k * k, 1],
        [c * k, 3],
      ],
      why: `Average = (1/${k}) × integral of ${term(c, 2)} from 0 to ${k} = (1/${k}) × ${frac(c * k ** 3, 3)} = ${frac(c * k * k, 3)}.`,
    });
  }),
  gen("riemann", (r) => {
    const parts = r.pick([2, 4]);
    const b = r.pick([2, 4]);
    const dx = b / parts;
    const side = r.pick(["left", "right", "midpoint"] as const);
    const f = (x: number) => x * x;
    const pointsOf = (s: "left" | "right" | "midpoint") =>
      Array.from({ length: parts }, (_, i) =>
        s === "left" ? i * dx : s === "right" ? (i + 1) * dx : (i + 0.5) * dx,
      );
    const sumOf = (s: "left" | "right" | "midpoint") =>
      pointsOf(s).reduce((acc, x) => acc + f(x) * dx, 0);
    const ans = sumOf(side);
    const others = (["left", "right", "midpoint"] as const).filter((s) => s !== side).map(sumOf);
    const pts = pointsOf(side);
    return numItem({
      q: `Estimate the integral of f(x) = x² from 0 to ${b} using ${parts} equal subintervals and ${side === "midpoint" ? "midpoints" : `${side} endpoints`}.`,
      ans,
      wrong: [...others, b ** 3 / 3, ans / dx],
      why: `Δx = ${num(dx)}. Using x = ${pts.map((x) => exact(x)).join(", ")}: sum = ${num(dx)} × (${pts.map((x) => exact(f(x))).join(" + ")}) = ${num(ans)}.`,
    });
  }),
  pairGen(
    "by-parts",
    BY_PARTS.map(([f, F]) => [f, F] as const),
    {
      ask: (f) => `Use integration by parts to find ∫ ${f} dx.`,
      askReverse: (F) => `Which function has the antiderivative ${F}?`,
      explain: (f) => BY_PARTS.find(([g]) => g === f)?.[2] ?? "",
    },
  ),
  gen("linear-substitution", (r) => {
    const k = r.int(2, 9);
    const type = r.int(0, 3);
    if (type === 0) {
      return textItem(
        `Find ∫ cos(${k}x) dx.`,
        `(1/${k}) sin(${k}x) + C`,
        [`${k} sin(${k}x) + C`, `sin(${k}x) + C`, `${MINUS}(1/${k}) sin(${k}x) + C`],
        `Let u = ${k}x, du = ${k} dx: ∫ cos(${k}x) dx = (1/${k}) sin(${k}x) + C. Check: its derivative is cos(${k}x).`,
      );
    }
    if (type === 1) {
      return textItem(
        `Find ∫ sin(${k}x) dx.`,
        `${MINUS}(1/${k}) cos(${k}x) + C`,
        [`(1/${k}) cos(${k}x) + C`, `${MINUS}${k} cos(${k}x) + C`, `${MINUS}cos(${k}x) + C`],
        `Let u = ${k}x, du = ${k} dx: ∫ sin(${k}x) dx = −(1/${k}) cos(${k}x) + C.`,
      );
    }
    if (type === 2) {
      return textItem(
        `Find ∫ e${sup(k)}ˣ dx.`,
        `(1/${k})e${sup(k)}ˣ + C`,
        [`${k}e${sup(k)}ˣ + C`, `e${sup(k)}ˣ + C`, `e${sup(k + 1)}ˣ/(${k + 1}) + C`],
        `Let u = ${k}x, du = ${k} dx: ∫ e^(${k}x) dx = (1/${k})e^(${k}x) + C.`,
      );
    }
    const b = nonZero(r, -9, 9);
    const inner = lin(1, b);
    return textItem(
      `Find ∫ 1/(${inner}) dx.`,
      `ln|${inner}| + C`,
      [`${MINUS}1/(${inner})² + C`, `ln|x| + ${n(b)} + C`, `(${inner})² + C`],
      `Let u = ${inner}, du = dx: ∫ du/u = ln|u| + C = ln|${inner}| + C.`,
    );
  }),
  pairGen(
    "definite-standard",
    [
      ["sin x from 0 to π", "2"],
      ["cos x from 0 to π/2", "1"],
      ["eˣ from 0 to 1", "e − 1"],
      ["1/x from 1 to e³", "3"],
      ["sin x from 0 to 2π", "0"],
      ["cos x from 0 to π/6", "1/2"],
      ["sec²x from 0 to π/3", "√3"],
      ["1/(1 + x²) from 0 to 1", "π/4"],
    ],
    {
      ask: (p) => `Evaluate the integral of ${p}.`,
      askReverse: (v) => `Which of these integrals equals ${v}?`,
      explain: (p, v) =>
        `The integral of ${p} equals ${v} (find an antiderivative and subtract its values at the limits).`,
    },
  ),
];

/* ───────────────────────── ch-6 Trigonometry ───────────────────────── */

const trigFacts: FactRow[] = [
  [
    "a radian",
    "the angle at the centre of a circle subtended by an arc equal in length to the radius",
  ],
  [
    "the unit circle",
    "the circle of radius 1 centred at the origin, on which the point at angle θ is (cos θ, sin θ)",
  ],
  [
    "the period of a function",
    "the smallest positive length after which the function's values repeat",
    "y = sin x repeats every 2π.",
  ],
  [
    "the amplitude",
    "half the distance between the maximum and minimum values of a sine or cosine wave",
  ],
  ["the sine rule", "the relation a/sin A = b/sin B = c/sin C in any triangle"],
  ["the cosine rule", "the relation c² = a² + b² − 2ab cos C in any triangle"],
  ["the Pythagorean identity", "the identity sin²θ + cos²θ = 1"],
  [
    "a reference angle",
    "the acute angle between the terminal side of an angle and the x-axis",
    "For an angle of 150°, the acute angle to the x-axis is 30°.",
  ],
  [
    "coterminal angles",
    "angles in standard position that end on the same side, differing by a multiple of 360°",
    "60° and 420° end in the same position.",
  ],
  [
    "an angle of elevation",
    "the angle between the horizontal and the line of sight up to an object",
    "Looking up from the ground to the top of a tree.",
  ],
  [
    "an angle of depression",
    "the angle between the horizontal and the line of sight down to an object",
    "Looking down from a cliff top to a boat at sea.",
  ],
  ["the principal value of arcsin x", "the angle between −π/2 and π/2 whose sine is x"],
];

const EXACT: Record<number, readonly [string, string, string]> = {
  0: ["0", "1", "0"],
  30: ["1/2", "√3/2", "√3/3"],
  45: ["√2/2", "√2/2", "1"],
  60: ["√3/2", "1/2", "√3"],
  90: ["1", "0", "not defined"],
  120: ["√3/2", "−1/2", "−√3"],
  135: ["√2/2", "−√2/2", "−1"],
  150: ["1/2", "−√3/2", "−√3/3"],
  180: ["0", "−1", "0"],
  210: ["−1/2", "−√3/2", "√3/3"],
  225: ["−√2/2", "−√2/2", "1"],
  240: ["−√3/2", "−1/2", "√3"],
  270: ["−1", "0", "not defined"],
  300: ["−√3/2", "1/2", "−√3"],
  315: ["−√2/2", "√2/2", "−1"],
  330: ["−1/2", "√3/2", "−√3/3"],
};
const ANGLES = Object.keys(EXACT).map(Number);
const ALL_VALUES = [
  "0",
  "1/2",
  "√2/2",
  "√3/2",
  "1",
  "−1/2",
  "−√2/2",
  "−√3/2",
  "−1",
  "√3",
  "√3/3",
  "−√3",
  "−√3/3",
  "not defined",
];
const negate = (v: string) =>
  v === "0" || v === "not defined" ? v : v.startsWith("−") ? v.slice(1) : `−${v}`;

function quadrantNote(deg: number): string {
  if (deg % 90 === 0)
    return `The point at ${deg}° on the unit circle is (${EXACT[deg][1]}, ${EXACT[deg][0]}).`;
  const quadrant = Math.floor(deg / 90) + 1;
  const ref =
    quadrant === 1 ? deg : quadrant === 2 ? 180 - deg : quadrant === 3 ? deg - 180 : 360 - deg;
  return `${deg}° is in quadrant ${quadrant} with reference angle ${ref}°.`;
}

const SINE_RULE: ReadonlyArray<readonly [number, number, (a: number) => string]> = [
  [30, 90, (a) => n(2 * a)],
  [30, 45, (a) => surd(a, 2)],
  [30, 60, (a) => surd(a, 3)],
  [45, 90, (a) => surd(a, 2)],
  [90, 30, (a) => frac(a, 2)],
  [45, 30, (a) => surd(a, 2, 2)],
  [60, 30, (a) => surd(a, 3, 3)],
  [60, 90, (a) => surd(2 * a, 3, 3)],
];
const SIN_TEXT: Record<number, string> = { 30: "1/2", 45: "√2/2", 60: "√3/2", 90: "1" };

const trigGens: Generator[] = [
  gen("radians", (r) => {
    const deg = r.pick([
      15, 18, 20, 30, 36, 40, 45, 60, 72, 75, 90, 120, 135, 150, 210, 225, 240, 270, 300, 315, 330,
      360, 540, 720,
    ]);
    if (r.next() < 0.5) {
      const ans = pi(deg, 180);
      return textItem(
        `Convert ${deg}° to radians.`,
        ans,
        [pi(deg, 90), pi(deg, 360), pi(deg + 180, 180), ...(deg < 180 ? [pi(180 - deg, 180)] : [])],
        `Multiply by π/180: ${deg} × π/180 = ${ans}.`,
      );
    }
    const others = [deg / 2, deg * 2, deg + 90, Math.abs(180 - deg)].filter(
      (x) => x > 0 && x !== deg,
    );
    return textItem(
      `Convert ${pi(deg, 180)} radians to degrees.`,
      `${deg}°`,
      others.map((x) => `${num(x)}°`),
      `Multiply by 180/π: ${pi(deg, 180)} × 180/π = ${deg}°.`,
    );
  }),
  gen("exact-value", (r) => {
    const deg = r.pick(ANGLES);
    const fn = r.int(0, 2);
    const name = ["sin", "cos", "tan"][fn];
    const ans = EXACT[deg][fn];
    const radians = r.next() < 0.4;
    const angleText = radians ? pi(deg, 180) : `${deg}°`;
    const near = [negate(ans), EXACT[deg][fn === 0 ? 1 : 0], ...r.sample(ALL_VALUES, 6)];
    return textItem(
      `What is the exact value of ${name} ${angleText}?`,
      ans,
      near.filter((v) => v !== ans),
      `${quadrantNote(deg)} So ${name} ${angleText} = ${ans}.`,
    );
  }),
  gen("right-triangle", (r) => {
    const [a, b, c] = r.pick([
      [3, 4, 5],
      [5, 12, 13],
      [8, 15, 17],
      [7, 24, 25],
      [20, 21, 29],
    ] as const);
    const k = r.pick([1, 2, 3]);
    const fn = r.pick(["sin", "cos", "tan"] as const);
    const value: [number, number] = fn === "sin" ? [a, c] : fn === "cos" ? [b, c] : [a, b];
    const rule =
      fn === "sin"
        ? "opposite ÷ hypotenuse = BC ÷ AB"
        : fn === "cos"
          ? "adjacent ÷ hypotenuse = AC ÷ AB"
          : "opposite ÷ adjacent = BC ÷ AC";
    return fracItem({
      q: `In right triangle ABC, angle C = 90°, BC = ${a * k}, AC = ${b * k} and AB = ${c * k}. What is ${fn} A?`,
      ans: value,
      wrong: [
        [b, c],
        [a, c],
        [a, b],
        [b, a],
        [c, a],
      ],
      why: `${fn} A = ${rule} = ${k === 1 ? frac(value[0], value[1]) : `${value[0] * k}/${value[1] * k} = ${frac(value[0], value[1])}`}.`,
    });
  }),
  pairGen(
    "identities",
    [
      ["sin²x + cos²x", "1"],
      ["1 + tan²x", "sec²x"],
      ["1 + cot²x", "csc²x"],
      ["sin 2x", "2 sin x cos x"],
      ["cos²x − sin²x", "cos 2x"],
      ["sin(−x)", "−sin x"],
      ["tan(−x)", "−tan x"],
      ["sin(90° − x)", "cos x"],
      ["cos(90° − x)", "sin x"],
      ["sin x / cos x", "tan x"],
      ["sin(x + y)", "sin x cos y + cos x sin y"],
      ["cos(x + y)", "cos x cos y − sin x sin y"],
      ["2 tan x / (1 − tan²x)", "tan 2x"],
      ["cos(180° − x)", "−cos x"],
    ],
    {
      ask: (e) => `Which expression is identically equal to ${e}?`,
      askReverse: (e) => `Which expression is identically equal to ${e}?`,
      explain: (e, v) => `${e} = ${v} for every x where both sides are defined.`,
    },
  ),
  gen("cosine-rule", (r) => {
    const obtuse = r.next() < 0.35;
    // Whole-number triangles: c² = a² + b² + ab when C = 120°, a² + b² − ab when C = 60°.
    const triangles: ReadonlyArray<readonly [number, number, number]> = obtuse
      ? [
          [3, 5, 7],
          [7, 8, 13],
          [5, 16, 19],
        ]
      : [
          [3, 8, 7],
          [5, 8, 7],
          [7, 15, 13],
          [8, 15, 13],
          [5, 21, 19],
          [16, 21, 19],
        ];
    const [a, b, c] = r.pick(triangles);
    const k = r.pick([1, 2, 3]);
    const angle = obtuse ? 120 : 60;
    const other = Math.sqrt(a * a + b * b + (obtuse ? -a * b : a * b)) * k;
    return numItem({
      q: `In triangle ABC, a = ${a * k}, b = ${b * k} and angle C = ${angle}°. Find side c.`,
      ans: c * k,
      wrong: [Math.sqrt(a * a + b * b) * k, other, (a + b) * k, Math.abs(b - a) * k],
      why: `c² = a² + b² − 2ab cos C = ${a * k}² + ${b * k}² − 2 × ${a * k} × ${b * k} × (${obtuse ? "−1/2" : "1/2"}) = ${(c * k) ** 2}, so c = ${c * k}.`,
    });
  }),
  gen("sine-rule", (r) => {
    const [A, B, make] = r.pick(SINE_RULE);
    const a = r.int(2, 12);
    const ans = make(a);
    const others = SINE_RULE.filter(([x, y]) => x !== A || y !== B).map(([, , f]) => f(a));
    return textItem(
      `In triangle ABC, angle A = ${A}°, angle B = ${B}° and side a = ${a}. Find side b.`,
      ans,
      [...r.shuffle(others), n(a)],
      `Sine rule: b = a × sin B ÷ sin A = ${a} × (${SIN_TEXT[B]}) ÷ (${SIN_TEXT[A]}) = ${ans}.`,
    );
  }),
  gen("period-amplitude", (r) => {
    const A = nonZero(r, -5, 5);
    const [bn, bd] = r.pick([
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
      [1, 2],
      [1, 3],
    ] as const);
    const D = r.int(-3, 3);
    const fn = r.pick(["sin", "cos"]);
    const inner = bd === 1 ? (bn === 1 ? "x" : `${bn}x`) : `x/${bd}`;
    const head = A === 1 ? "" : A === -1 ? MINUS : n(A);
    const expr = `y = ${head}${fn}(${inner})${D === 0 ? "" : ` ${signed(D)}`}`;
    if (r.next() < 0.6) {
      const ans = pi(2 * bd, bn);
      return textItem(
        `What is the period of ${expr}?`,
        ans,
        [pi(bd, bn), pi(2 * bn, bd), pi(4 * bd, bn), n(Math.abs(A))].filter((v) => v !== ans),
        `For y = A ${fn}(Bx) + D the period is 2π/B. Here B = ${frac(bn, bd)}, so the period is ${ans}.`,
      );
    }
    return numItem({
      q: `What is the amplitude of ${expr}?`,
      ans: Math.abs(A),
      wrong: [A, Math.abs(A) + D, 2 * Math.abs(A), Math.abs(A) * (bn / bd)],
      why: `The amplitude is |A| = |${n(A)}| = ${Math.abs(A)}. Adding ${n(D)} moves the wave up or down but does not change its height.`,
    });
  }),
  pairGen(
    "solve-equation",
    [
      ["sin x = 1/2", "x = π/6 or x = 5π/6"],
      ["sin x = −1/2", "x = 7π/6 or x = 11π/6"],
      ["cos x = 1/2", "x = π/3 or x = 5π/3"],
      ["cos x = −1/2", "x = 2π/3 or x = 4π/3"],
      ["tan x = 1", "x = π/4 or x = 5π/4"],
      ["tan x = −1", "x = 3π/4 or x = 7π/4"],
      ["sin x = √2/2", "x = π/4 or x = 3π/4"],
      ["cos x = √2/2", "x = π/4 or x = 7π/4"],
      ["sin x = √3/2", "x = π/3 or x = 2π/3"],
      ["cos x = −√3/2", "x = 5π/6 or x = 7π/6"],
      ["tan x = √3", "x = π/3 or x = 4π/3"],
      ["cos x = 0", "x = π/2 or x = 3π/2"],
    ],
    {
      ask: (eq) => `Solve ${eq} for 0 ≤ x < 2π.`,
      askReverse: (sol) => `Which equation has exactly the solutions ${sol} for 0 ≤ x < 2π?`,
      explain: (eq, sol) =>
        `On 0 ≤ x < 2π, ${eq} holds for ${sol}: use the reference angle and the signs in each quadrant.`,
    },
  ),
  pairGen(
    "inverse-trig",
    [
      ["arcsin(1/2)", "π/6"],
      ["arcsin(−1/2)", "−π/6"],
      ["arccos(1/2)", "π/3"],
      ["arccos(−1/2)", "2π/3"],
      ["arctan(1)", "π/4"],
      ["arctan(−1)", "−π/4"],
      ["arcsin(1)", "π/2"],
      ["arccos(−1)", "π"],
      ["arcsin(0)", "0"],
      ["arccos(−√3/2)", "5π/6"],
      ["arcsin(−√3/2)", "−π/3"],
      ["arccos(−√2/2)", "3π/4"],
    ],
    {
      ask: (e) => `What is the principal value of ${e}?`,
      explain: (e, v) => {
        const range = e.startsWith("arccos")
          ? "[0, π]"
          : e.startsWith("arcsin")
            ? "[−π/2, π/2]"
            : "(−π/2, π/2)";
        return `${e} = ${v}: the principal value of ${e.slice(0, 6)} lies in ${range}.`;
      },
    },
  ),
  gen("quadrant", (r) => {
    const q = r.int(1, 4);
    const signs: Record<string, [boolean, boolean, boolean, boolean]> = {
      sin: [true, true, false, false],
      cos: [true, false, false, true],
      tan: [true, false, true, false],
    };
    const [f1, f2] = r.pick([
      ["sin", "cos"],
      ["sin", "tan"],
      ["cos", "tan"],
    ] as const);
    const mark = (fn: "sin" | "cos" | "tan") => `${fn} θ ${signs[fn][q - 1] ? ">" : "<"} 0`;
    const names = [
      "the first quadrant",
      "the second quadrant",
      "the third quadrant",
      "the fourth quadrant",
    ];
    return textItem(
      `In which quadrant does θ lie if ${mark(f1)} and ${mark(f2)}?`,
      names[q - 1],
      names.filter((_, i) => i !== q - 1),
      `sin is positive in quadrants 1 and 2, cos in quadrants 1 and 4, and tan in quadrants 1 and 3. Only ${names[q - 1]} fits both conditions.`,
    );
  }),
  gen("arc-sector", (r) => {
    const R = r.int(2, 12);
    const [tn, td] = r.pick([
      [1, 6],
      [1, 4],
      [1, 3],
      [1, 2],
      [2, 3],
      [3, 4],
      [5, 6],
      [1, 1],
      [3, 2],
    ] as const);
    const angle = pi(tn, td);
    if (r.next() < 0.5) {
      return textItem(
        `A circle has radius ${R} cm. What is the length of the arc cut off by a central angle of ${angle} radians?`,
        `${pi(R * tn, td)} cm`,
        [`${pi(R * R * tn, 2 * td)} cm`, `${pi(2 * R * tn, td)} cm`, `${pi(tn, R * td)} cm`],
        `Arc length s = rθ = ${R} × ${angle} = ${pi(R * tn, td)} cm.`,
      );
    }
    return textItem(
      `A circle has radius ${R} cm. What is the area of the sector with a central angle of ${angle} radians?`,
      `${pi(R * R * tn, 2 * td)} cm²`,
      [`${pi(R * R * tn, td)} cm²`, `${pi(R * tn, td)} cm²`, `${pi(R * tn, 2 * td)} cm²`],
      `Sector area = ½r²θ = ½ × ${R}² × ${angle} = ${pi(R * R * tn, 2 * td)} cm².`,
    );
  }),
  gen("elevation", (r) => {
    const d = r.int(2, 20) * 5;
    const ang = r.pick([30, 45, 60] as const);
    const height = (a: 30 | 45 | 60) => (a === 45 ? n(d) : a === 60 ? surd(d, 3) : surd(d, 3, 3));
    return textItem(
      `From a point ${d} m from the foot of a tower on level ground, the angle of elevation of its top is ${ang}°. How tall is the tower?`,
      `${height(ang)} m`,
      [
        ...([30, 45, 60] as const).filter((x) => x !== ang).map((x) => `${height(x)} m`),
        `${n(d / 2)} m`,
        `${n(2 * d)} m`,
      ],
      `tan ${ang}° = height ÷ ${d}, so height = ${d} × tan ${ang}° = ${height(ang)} m.`,
    );
  }),
];

/* ───────────────────────── ch-7 Sequences & Series ───────────────────────── */

const sequencesFacts: FactRow[] = [
  ["a sequence", "an ordered list of numbers, often given by a rule for the nth term"],
  [
    "an arithmetic sequence",
    "a sequence in which each term is found by adding the same number to the previous term",
    "3, 7, 11, 15, …",
  ],
  [
    "a geometric sequence",
    "a sequence in which each term is found by multiplying the previous term by the same number",
    "5, 15, 45, 135, …",
  ],
  [
    "the common difference",
    "the fixed amount added to each term of an arithmetic sequence to get the next",
  ],
  [
    "the common ratio",
    "the fixed number each term of a geometric sequence is multiplied by to get the next",
  ],
  ["a series", "the sum of the terms of a sequence"],
  ["a partial sum", "the sum of the first n terms of a series, written Sₙ"],
  [
    "a convergent series",
    "a series whose partial sums approach a finite limit",
    "1/2 + 1/4 + 1/8 + … gets closer and closer to 1.",
  ],
  [
    "the harmonic series",
    "the series 1 + 1/2 + 1/3 + 1/4 + …, which diverges even though its terms approach 0",
  ],
  [
    "the nth-term test",
    "the rule that if the terms of a series do not approach 0, the series diverges",
  ],
  [
    "the ratio test",
    "a test that compares the limit of |aₙ₊₁/aₙ| with 1 to decide whether a series converges",
  ],
  ["a p-series", "a series of the form Σ 1/nᵖ, which converges when p > 1 and diverges when p ≤ 1"],
  [
    "sigma notation",
    "a compact way to write a sum using the Greek letter Σ with an index and limits",
  ],
  [
    "a recursive formula",
    "a rule that defines each term of a sequence from the term or terms before it",
    "a₁ = 2 and aₙ₊₁ = 3aₙ − 1.",
  ],
];

const SERIES_REASONS: Record<string, string> = {
  "Σ 1/n²": "a p-series with p = 2 > 1",
  "Σ (1/2)ⁿ": "geometric with |r| = 1/2 < 1",
  "Σ 1/n³": "a p-series with p = 3 > 1",
  "Σ (−1)ⁿ⁺¹/n": "by the alternating series test",
  "Σ (3/4)ⁿ": "geometric with |r| = 3/4 < 1",
  "Σ 1/n!": "by the ratio test, since aₙ₊₁/aₙ → 0",
  "Σ 1/n": "it is the harmonic series",
  "Σ n": "its terms do not approach 0",
  "Σ 2ⁿ": "geometric with |r| = 2 > 1",
  "Σ 1/√n": "a p-series with p = 1/2 ≤ 1",
  "Σ (5/4)ⁿ": "geometric with |r| = 5/4 > 1",
  "Σ (−1)ⁿ": "its terms do not approach 0",
  "Σ n/(n + 1)": "its terms approach 1, not 0",
};

const sequencesGens: Generator[] = [
  gen("arithmetic-term", (r) => {
    const a1 = r.int(-20, 30);
    const d = nonZero(r, -9, 9);
    const k = r.int(5, 40);
    const ans = a1 + (k - 1) * d;
    return numItem({
      q: `What is the ${ordinal(k)} term of the arithmetic sequence ${numList([a1, a1 + d, a1 + 2 * d, a1 + 3 * d])}, …?`,
      ans,
      wrong: [a1 + k * d, a1 + (k - 2) * d, k * d, a1 + (k - 1) + d],
      why: `aₙ = a₁ + (n − 1)d = ${n(a1)} + (${k} − 1) × ${paren(d)} = ${n(ans)}.`,
    });
  }),
  gen("arithmetic-sum", (r) => {
    const a1 = r.int(-10, 20);
    const d = nonZero(r, -5, 9);
    const k = r.int(6, 30);
    const sum = (k * (2 * a1 + (k - 1) * d)) / 2;
    return numItem({
      q: `Find the sum of the first ${k} terms of the arithmetic sequence ${numList([a1, a1 + d, a1 + 2 * d])}, …`,
      ans: sum,
      wrong: [
        k * (a1 + (k - 1) * d),
        (k * (2 * a1 + k * d)) / 2,
        ((k - 1) * (2 * a1 + (k - 2) * d)) / 2,
        k * (a1 + d),
      ],
      why: `Sₙ = (n/2)[2a₁ + (n − 1)d] = (${k}/2)[2 × ${paren(a1)} + ${k - 1} × ${paren(d)}] = ${n(sum)}.`,
    });
  }),
  gen("geometric-term", (r) => {
    const a1 = nonZero(r, -5, 6);
    const ratio = r.pick([2, 3, -2, -3, 4, 5]);
    const k = r.int(4, Math.abs(ratio) > 3 ? 6 : 9);
    const ans = a1 * ratio ** (k - 1);
    return numItem({
      q: `What is the ${ordinal(k)} term of the geometric sequence ${numList([a1, a1 * ratio, a1 * ratio ** 2])}, …?`,
      ans,
      wrong: [a1 * ratio ** k, a1 * ratio ** (k - 2), a1 + (k - 1) * ratio, -ans],
      why: `aₙ = a₁rⁿ⁻¹ = ${n(a1)} × ${paren(ratio)}${sup(k - 1)} = ${n(ans)}.`,
    });
  }),
  gen("geometric-sum", (r) => {
    const a1 = r.int(1, 9);
    const ratio = r.pick([2, 3, -2]);
    const k = r.int(4, 8);
    const sum = (a1 * (ratio ** k - 1)) / (ratio - 1);
    return numItem({
      q: `Find the sum of the first ${k} terms of the geometric sequence ${numList([a1, a1 * ratio, a1 * ratio ** 2])}, …`,
      ans: sum,
      wrong: [
        (a1 * (ratio ** (k + 1) - 1)) / (ratio - 1),
        a1 * ratio ** (k - 1),
        a1 * (ratio ** k - 1),
        (a1 * (ratio ** (k - 1) - 1)) / (ratio - 1),
      ],
      why: `Sₙ = a₁(rⁿ − 1)/(r − 1) = ${a1} × (${paren(ratio)}${sup(k)} − 1)/(${n(ratio)} − 1) = ${n(sum)}.`,
    });
  }),
  gen("infinite-geometric", (r) => {
    const a1 = nonZero(r, -12, 18);
    const [rn, rd] = r.pick([
      [1, 2],
      [1, 3],
      [2, 3],
      [1, 4],
      [3, 4],
      [-1, 2],
      [-1, 3],
      [1, 5],
      [2, 5],
      [-2, 3],
    ] as const);
    return fracItem({
      q: `Find the sum of the infinite geometric series with first term ${n(a1)} and common ratio ${frac(rn, rd)}.`,
      ans: [a1 * rd, rd - rn],
      wrong: [
        [a1 * rd, rd + rn],
        [a1, rd - rn],
        [a1 * (rd - rn), rd],
        [a1 * rn, rd - rn],
      ],
      why: `|r| < 1, so S = a₁/(1 − r) = ${n(a1)} ÷ (1 − ${frac(rn, rd)}) = ${n(a1)} ÷ ${frac(rd - rn, rd)} = ${frac(a1 * rd, rd - rn)}.`,
    });
  }),
  gen("find-terms", (r) => {
    const a1 = r.int(-10, 20);
    const d = nonZero(r, -7, 9);
    const m = r.int(2, 6);
    const k = m + r.int(3, 10);
    const am = a1 + (m - 1) * d;
    const ak = a1 + (k - 1) * d;
    const stem = `In an arithmetic sequence, the ${ordinal(m)} term is ${n(am)} and the ${ordinal(k)} term is ${n(ak)}.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${stem} What is the common difference?`,
        ans: d,
        wrong: [(ak - am) / (k - m + 1), ak - am, (ak + am) / (k - m), -d],
        why: `${k - m} steps take the sequence from ${n(am)} to ${n(ak)}: d = (${n(ak)} − ${paren(am)}) ÷ ${k - m} = ${n(d)}.`,
      });
    }
    return numItem({
      q: `${stem} What is the first term?`,
      ans: a1,
      wrong: [am - m * d, am - d, d, ak - k * d],
      why: `d = (${n(ak)} − ${paren(am)}) ÷ ${k - m} = ${n(d)}, and a₁ = a${sub(m)} − ${m - 1}d = ${n(am)} − ${m - 1} × ${paren(d)} = ${n(a1)}.`,
    });
  }),
  gen("sums", (r) => {
    const type = r.int(0, 3);
    if (type === 0) {
      const k = r.int(10, 100);
      const ans = (k * (k + 1)) / 2;
      return numItem({
        q: `Evaluate 1 + 2 + 3 + … + ${k}.`,
        ans,
        wrong: [(k * (k - 1)) / 2, k * k, (k * k) / 2, k * (k + 1)],
        why: `1 + 2 + … + n = n(n + 1)/2 = ${k} × ${k + 1}/2 = ${n(ans)}.`,
      });
    }
    if (type === 1) {
      const k = r.int(5, 20);
      const ans = (k * (k + 1) * (2 * k + 1)) / 6;
      return numItem({
        q: `Evaluate 1² + 2² + 3² + … + ${k}².`,
        ans,
        wrong: [
          ((k * (k + 1)) / 2) ** 2,
          (k * (k + 1)) / 2,
          k ** 3,
          (k * (k + 1) * (2 * k - 1)) / 6,
        ],
        why: `1² + 2² + … + n² = n(n + 1)(2n + 1)/6 = ${k} × ${k + 1} × ${2 * k + 1}/6 = ${n(ans)}.`,
      });
    }
    if (type === 2) {
      const k = r.int(10, 50);
      return numItem({
        q: `Evaluate 1 + 3 + 5 + … + ${2 * k - 1}.`,
        ans: k * k,
        wrong: [(2 * k - 1) ** 2, k * (k + 1), ((2 * k - 1) * 2 * k) / 2, (k * k) / 2],
        why: `There are ${k} odd numbers, and the sum of the first n odd numbers is n² = ${n(k * k)}.`,
      });
    }
    const a = r.int(2, 6);
    const b = r.int(-3, 5);
    const k = r.int(8, 30);
    const first = a + b;
    const last = a * k + b;
    const ans = (k * (first + last)) / 2;
    return numItem({
      q: `Evaluate the sum of ${term(a, 1, "k")}${b === 0 ? "" : ` ${signed(b)}`} for k = 1 to ${k}, that is ${n(first)} + ${n(first + a)} + … + ${n(last)}.`,
      ans,
      wrong: [k * last, ((k - 1) * (first + last)) / 2, (a * k * (k + 1)) / 2, ans + b],
      why: `It is arithmetic with ${k} terms: sum = number of terms × (first + last)/2 = ${k} × (${n(first)} + ${n(last)})/2 = ${n(ans)}.`,
    });
  }),
  groupGen(
    "convergence",
    {
      "a convergent series": ["Σ 1/n²", "Σ (1/2)ⁿ", "Σ 1/n³", "Σ (−1)ⁿ⁺¹/n", "Σ (3/4)ⁿ", "Σ 1/n!"],
      "a divergent series": [
        "Σ 1/n",
        "Σ n",
        "Σ 2ⁿ",
        "Σ 1/√n",
        "Σ (5/4)ⁿ",
        "Σ (−1)ⁿ",
        "Σ n/(n + 1)",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}? (Every sum runs from n = 1 to ∞.)`,
      askNot: (label) =>
        `Which of the following is NOT ${label}? (Every sum runs from n = 1 to ∞.)`,
      explain: (item, label) => `${item} is ${label}: ${SERIES_REASONS[item] ?? ""}`,
    },
  ),
  gen("sequence-limit", (r) => {
    const p = nonZero(r, -6, 8);
    const q = r.int(-9, 9);
    const s = nonZero(r, -5, 7);
    const t = r.int(-9, 9);
    return fracItem({
      q: `What is the limit of aₙ = (${lin(p, q, "n")})/(${lin(s, t, "n")}) as n → ∞?`,
      ans: [p, s],
      wrong: [
        [q, t],
        [s, p],
        [0, 1],
        [p + q, s + t],
      ],
      why: `Divide the top and bottom by n: (${n(p)} ${signed(q)}/n)/(${n(s)} ${signed(t)}/n) → ${n(p)}/${n(s)} = ${frac(p, s)}.`,
    });
  }),
  gen("recursive", (r) => {
    const a1 = r.int(-3, 6);
    const m = r.pick([2, 3, -1, -2]);
    const c = r.int(-4, 5);
    const k = r.int(4, 6);
    const seq = [a1];
    while (seq.length < k + 1) seq.push(m * seq[seq.length - 1] + c);
    const ans = seq[k - 1];
    return numItem({
      q: `A sequence is defined by a₁ = ${n(a1)} and aₙ₊₁ = ${lin(m, c, "aₙ")}. What is a${sub(k)}?`,
      ans,
      wrong: [seq[k - 2], seq[k], a1 + (k - 1) * (m + c), m ** (k - 1) * a1],
      why: `Work forward: ${seq
        .slice(0, k)
        .map((v, i) => `a${sub(i + 1)} = ${n(v)}`)
        .join(", ")}.`,
    });
  }),
  gen("repeating-decimal", (r) => {
    if (r.next() < 0.6) {
      const ab = r.int(1, 98);
      if (ab % 11 === 0) return null;
      const digits = String(ab).padStart(2, "0");
      return fracItem({
        q: `Write 0.${digits}${digits}${digits}… (with "${digits}" repeating forever) as a fraction in lowest terms.`,
        ans: [ab, 99],
        wrong: [
          [ab, 100],
          [ab, 90],
          [ab + 1, 99],
          [ab, 999],
        ],
        why: `0.${digits}${digits}… = ${ab}/100 + ${ab}/100² + … = (${ab}/100) ÷ (1 − 1/100) = ${ab}/99 = ${frac(ab, 99)}.`,
      });
    }
    const a = r.int(1, 8);
    return fracItem({
      q: `Write 0.${String(a).repeat(4)}… (with the digit ${a} repeating forever) as a fraction in lowest terms.`,
      ans: [a, 9],
      wrong: [
        [a, 10],
        [a, 99],
        [a + 1, 10],
        [1, a],
      ],
      why: `0.${a}${a}${a}… = ${a}/10 + ${a}/100 + … = (${a}/10) ÷ (1 − 1/10) = ${a}/9 = ${frac(a, 9)}.`,
    });
  }),
  gen("compound-growth", (r) => {
    const P = r.int(1, 20) * 1000;
    const rate = r.pick([5, 8, 10, 12, 15, 20]);
    const years = r.int(2, 6);
    const A = P * (1 + rate / 100) ** years;
    const money = (x: number) => `${fixed(x, 2)} birr`;
    return numItem({
      q: `${n(P)} birr is deposited at ${rate}% interest compounded once a year. What is the balance after ${years} years?`,
      ans: A,
      format: money,
      wrong: [
        P * (1 + (rate / 100) * years),
        P * (1 + rate / 100) ** (years - 1),
        P * (1 + rate / 100) ** (years + 1),
        P * (rate / 100) * years,
      ],
      why: `The balances form a geometric sequence with ratio ${num(1 + rate / 100)}: A = ${n(P)} × ${num(1 + rate / 100)}${sup(years)} = ${money(A)}.`,
    });
  }),
];

/* ───────────────────────── ch-8 Probability & Statistics ───────────────────────── */

const probabilityFacts: FactRow[] = [
  [
    "the sample space",
    "the set of all possible outcomes of an experiment",
    "{1, 2, 3, 4, 5, 6} for one roll of a die.",
  ],
  ["an event", "a subset of the sample space, that is, a collection of outcomes"],
  [
    "mutually exclusive events",
    "events that cannot happen at the same time",
    "Getting a 2 and getting a 5 on a single roll of a die.",
  ],
  [
    "independent events",
    "events where the occurrence of one does not change the probability of the other",
    "Tossing a coin and rolling a die.",
  ],
  [
    "conditional probability",
    "the probability of an event given that another event has occurred, P(A | B) = P(A and B)/P(B)",
  ],
  ["the median", "the middle value of an ordered data set, or the mean of the two middle values"],
  ["the mode", "the value that occurs most often in a data set"],
  ["the range", "the difference between the largest and smallest values in a data set"],
  ["the variance", "the mean of the squared deviations of the data from their mean"],
  [
    "the standard deviation",
    "the square root of the variance, which measures how spread out the data are around the mean",
  ],
  [
    "a permutation",
    "an arrangement of objects in which order matters",
    "Counting the ways to award gold, silver and bronze medals to 8 runners.",
  ],
  [
    "a combination",
    "a selection of objects in which order does not matter",
    "Counting the ways to choose 3 members for a committee from 10 people.",
  ],
  ["a random variable", "a variable whose value is a numerical outcome of a random experiment"],
  ["the expected value", "the long-run average of a random variable, Σ x·P(x)"],
  [
    "the normal distribution",
    "a symmetric, bell-shaped distribution in which the mean, median and mode are equal",
  ],
  ["a z-score", "the number of standard deviations a value lies above or below the mean"],
];

const probabilityGens: Generator[] = [
  meanGen,
  medianGen,
  modeGen,
  spreadGen,
  diceGen,
  cardsGen,
  countingGen,
  probabilityRulesGen,
  drawTwoGen,
  coinsGen,
  expectedValueGen,
  conditionalGen,
  zScoreGen,
  gen("choose-value", (r) => {
    const nn = r.int(5, 15);
    const k = r.int(2, Math.min(6, nn - 2));
    const c = choose(nn, k);
    return numItem({
      q: `Evaluate C(${nn}, ${k}), the number of ways to choose ${k} items from ${nn}.`,
      ans: c,
      wrong: [choose(nn, k - 1), nn * k, choose(nn, k) * k, choose(nn - 1, k)],
      why: `C(${nn}, ${k}) = ${nn}! ÷ (${k}! × ${nn - k}!) = ${n(c)}.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: functionsFacts, gens: functionsGens, genShare: 0.8 },
  "ch-2": { facts: limitsFacts, gens: limitsGens, genShare: 0.8 },
  "ch-3": { facts: derivativesFacts, gens: derivativesGens, genShare: 0.85 },
  "ch-4": { facts: applicationsFacts, gens: applicationsGens, genShare: 0.8 },
  "ch-5": { facts: integrationFacts, gens: integrationGens, genShare: 0.85 },
  "ch-6": { facts: trigFacts, gens: trigGens, genShare: 0.85 },
  "ch-7": { facts: sequencesFacts, gens: sequencesGens, genShare: 0.85 },
  "ch-8": { facts: probabilityFacts, gens: probabilityGens, genShare: 0.8 },
};

export default spec;
