/** Mathematics for Social Sciences — worked-problem generators and key definitions per chapter. */

import { coef, fixed, frac, gcd, num, poly, signed, sup } from "../format";
import { fracItem, gen, numItem, textItem } from "../helpers";
import { MINUS, minusConst, nonZero, paren, surd } from "../mathtext";
import { PROBABILITY_GENS, STATS_GENS } from "../shared/stats";
import type { Rng } from "../rng";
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

const MONEY_FORMAT = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** Birr amounts: whole amounts as "1,250 birr", others with two decimals, "91.25 birr". */
function money(x: number): string {
  const v = Math.round(x * 100) / 100;
  return `${Number.isInteger(v) ? num(v) : MONEY_FORMAT.format(v)} birr`;
}

/** Percentages rounded to one decimal place. */
const pct1 = (x: number) => `${fixed(x, 1)}%`;
/** Signed percentage change, "+12%" / "−8.5%". */
const change1 = (x: number) => `${x > 0 ? "+" : ""}${fixed(x, 1)}%`;

/** A signed x-term for writing working: sx(3) → "+ 3x", sx(-1) → "− x". */
const sx = (c: number, v = "x") => signed(c, coef(Math.abs(c), v));

/** Sum of terms in several variables: terms([[3, "x"], [−2, "y"]]) → "3x − 2y". */
function terms(list: ReadonlyArray<readonly [number, string]>): string {
  const parts: string[] = [];
  for (const [c, v] of list) {
    if (c === 0) continue;
    const body = v ? coef(Math.abs(c), v) : n(Math.abs(c));
    if (parts.length === 0) parts.push(c < 0 ? `${MINUS}${body}` : body);
    else parts.push(`${c < 0 ? MINUS : "+"} ${body}`);
  }
  return parts.length ? parts.join(" ") : "0";
}

const NAMES = [
  ["Almaz", "Bekele"],
  ["Hana", "Dawit"],
  ["Selam", "Yonas"],
  ["Meron", "Abel"],
  ["Tigist", "Kebede"],
] as const;

/* ───────────────────────── ch-1 Algebra Review ───────────────────────── */

const algebraFacts: FactRow[] = [
  ["a variable", "a letter or symbol that stands for an unknown or changing number"],
  [
    "a coefficient",
    "the number that multiplies a variable in a term",
    "In the term 7x², the number 7 is this.",
  ],
  [
    "like terms",
    "terms with exactly the same variables raised to the same powers",
    "3x²y and −5x²y can be added to give −2x²y.",
  ],
  [
    "a constant term",
    "a term with no variable, whose value never changes",
    "In 2x + 9, the 9 stays the same whatever x is.",
  ],
  [
    "an algebraic expression",
    "a combination of numbers, variables and operations with no equals sign",
    "4a − 3b + 2 can be evaluated for given values but cannot be solved.",
  ],
  ["an equation", "a statement that two expressions are equal"],
  ["a polynomial", "a sum of terms in which the variables have only whole-number powers"],
  ["a binomial", "a polynomial with exactly two terms", "x + 7 and 3a² − 2b each have two terms."],
  [
    "factorisation",
    "writing an expression as a product of simpler factors",
    "Rewriting x² − 9 as (x − 3)(x + 3).",
  ],
  [
    "an exponent",
    "a number showing how many times the base is used as a factor",
    "In 2⁴ = 2 × 2 × 2 × 2, the small 4 counts the factors.",
  ],
  [
    "the reciprocal of a number",
    "the number that gives 1 when multiplied by it",
    "1/5 is paired with 5 because 5 × 1/5 = 1.",
  ],
  ["the distributive law", "the rule a(b + c) = ab + ac", "3(x + 4) = 3x + 12."],
  [
    "a rational number",
    "a number that can be written as a fraction p/q of integers with q ≠ 0",
    "0.75 can be written as 3/4.",
  ],
  [
    "an irrational number",
    "a number that cannot be written as a fraction of integers; its decimal never ends or repeats",
    "√2 = 1.41421356… goes on forever without repeating.",
  ],
  [
    "a prime number",
    "a whole number greater than 1 whose only factors are 1 and itself",
    "2, 3, 5, 7, 11 and 13.",
  ],
];

const algebraGens: Generator[] = [
  gen("exponent-laws", (r) => {
    const v = r.pick(["x", "a", "y"]);
    const pw = (e: number) => (e === 0 ? "1" : e === 1 ? v : `${v}${sup(e)}`);
    let m = r.int(2, 9);
    const k = r.int(2, 9);
    const type = r.int(0, 2);
    if (type === 0) {
      return textItem(
        `Simplify ${pw(m)} · ${pw(k)}.`,
        pw(m + k),
        [pw(m * k), `2${pw(m + k)}`, pw(Math.abs(m - k)), pw(m + k + 1)],
        `When multiplying powers of the same base, add the exponents: ${m} + ${k} = ${m + k}, so the answer is ${pw(m + k)}.`,
      );
    }
    if (type === 1) {
      return textItem(
        `Simplify (${pw(m)})${sup(k)}.`,
        pw(m * k),
        [pw(m + k), `${k}${pw(m)}`, pw(m * k - 1), pw(m * k + 1)],
        `A power of a power multiplies the exponents: ${m} × ${k} = ${m * k}, so the answer is ${pw(m * k)}.`,
      );
    }
    if (m <= k) m = k + r.int(1, 4);
    return textItem(
      `Simplify ${pw(m)} ÷ ${pw(k)}.`,
      pw(m - k),
      [pw(m + k), `${pw(m)}/${k}`, pw(m * k), ...(m % k === 0 ? [pw(m / k)] : [])],
      `When dividing powers of the same base, subtract the exponents: ${m} − ${k} = ${m - k}, so the answer is ${pw(m - k)}.`,
    );
  }),
  gen("powers", (r) => {
    const b = r.int(2, 9);
    const type = r.int(0, 3);
    if (type === 0) {
      return numItem({
        q: `What is the value of ${b}⁰?`,
        ans: 1,
        wrong: [0, b, -1, 10],
        why: `Any non-zero number raised to the power 0 equals 1, so ${b}⁰ = 1.`,
      });
    }
    if (type === 1) {
      const k = r.int(1, b > 5 ? 2 : 3);
      return fracItem({
        q: `What is the value of ${b}${sup(-k)}?`,
        ans: [1, b ** k],
        wrong: [
          [-(b ** k), 1],
          [1, b * k],
          [-b * k, 1],
          [b ** k, 1],
        ],
        why: `A negative exponent means a reciprocal: ${b}${sup(-k)} = 1/${b}${sup(k)} = 1/${b ** k}.`,
      });
    }
    if (type === 2) {
      const p = r.int(1, 4);
      const q = r.int(1, 3);
      const base = r.pick([2, 3, 5, 10]);
      if (base ** (p + q) > 100000) return null;
      return numItem({
        q: `Calculate ${base}${sup(p)} × ${base}${sup(q)}.`,
        ans: base ** (p + q),
        wrong: [base ** (p * q), (base * base) ** (p + q), base * (p + q), base ** (p + q - 1)],
        why: `Add the exponents: ${base}${sup(p)} × ${base}${sup(q)} = ${base}${sup(p + q)} = ${n(base ** (p + q))}.`,
      });
    }
    const [text, value, why] = r.pick([
      ["8^(2/3)", 4, "∛8 = 2, and 2² = 4"],
      ["27^(2/3)", 9, "∛27 = 3, and 3² = 9"],
      ["16^(3/4)", 8, "the fourth root of 16 is 2, and 2³ = 8"],
      ["25^(3/2)", 125, "√25 = 5, and 5³ = 125"],
      ["4^(3/2)", 8, "√4 = 2, and 2³ = 8"],
      ["81^(1/2)", 9, "√81 = 9"],
      ["64^(1/3)", 4, "∛64 = 4"],
      ["32^(2/5)", 4, "the fifth root of 32 is 2, and 2² = 4"],
      ["9^(3/2)", 27, "√9 = 3, and 3³ = 27"],
      ["100^(3/2)", 1000, "√100 = 10, and 10³ = 1,000"],
    ] as const);
    return numItem({
      q: `Evaluate ${text}.`,
      ans: value,
      wrong: [value * 2, value / 2, value + 1, value * value],
      why: `The denominator of a fractional exponent is a root and the numerator is a power: ${why}.`,
    });
  }),
  gen("expand", (r) => {
    const a = nonZero(r, -9, 9);
    const b = nonZero(r, -9, 9);
    const type = r.int(0, 2);
    if (type === 0) {
      return textItem(
        `Expand (${lin(1, a)})(${lin(1, b)}).`,
        quad(1, a + b, a * b),
        [quad(1, 0, a * b), quad(1, a + b, -a * b), quad(1, a * b, a + b), quad(1, a - b, a * b)],
        `Multiply every term by every term: x² ${sx(b)} ${sx(a)} ${signed(a * b)} = ${quad(1, a + b, a * b)}.`,
      );
    }
    if (type === 1) {
      return textItem(
        `Expand (${lin(1, a)})².`,
        quad(1, 2 * a, a * a),
        [quad(1, 0, a * a), quad(1, a, a * a), quad(1, 2 * a, 2 * a), quad(1, -2 * a, a * a)],
        `(${lin(1, a)})² = x² + 2 × ${paren(a)} × x + ${paren(a)}² = ${quad(1, 2 * a, a * a)}. Do not forget the middle term.`,
      );
    }
    const p = r.int(2, 5);
    const q = r.int(2, 5);
    const middle = p * b + q * a;
    return textItem(
      `Expand (${lin(p, a)})(${lin(q, b)}).`,
      quad(p * q, middle, a * b),
      [
        quad(p * q, 0, a * b),
        quad(p * q, a + b, a * b),
        quad(p + q, middle, a * b),
        quad(p * q, p * a + q * b, a * b),
      ],
      `First terms: ${p}x × ${q}x = ${p * q}x². Middle: ${p}x × ${paren(b)} + ${paren(a)} × ${q}x = ${middle === 0 ? "0" : coef(middle, "x")}. Last: ${paren(a)} × ${paren(b)} = ${n(a * b)}. So the answer is ${quad(p * q, middle, a * b)}.`,
    );
  }),
  gen("factorise", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const a = nonZero(r, -9, 9);
      const b = nonZero(r, -9, 9);
      // Repeated or opposite roots are asked elsewhere and would give equivalent options here.
      if (a === b || a === -b) return null;
      const f = (p: number, q: number) => `(${lin(1, p)})(${lin(1, q)})`;
      return textItem(
        `Factorise ${quad(1, a + b, a * b)}.`,
        f(a, b),
        [f(-a, -b), f(a, -b), f(-a, b), f(a + b, a * b)],
        `Find two numbers whose product is ${n(a * b)} and whose sum is ${n(a + b)}: they are ${n(a)} and ${n(b)}. So ${quad(1, a + b, a * b)} = ${f(a, b)}.`,
      );
    }
    if (type === 1) {
      const k = r.int(2, 12);
      const sq = k * k;
      return textItem(
        `Factorise x² − ${sq}.`,
        `(x − ${k})(x + ${k})`,
        [`(x − ${k})²`, `(x + ${k})²`, `(x − ${sq})(x + 1)`, `x(x − ${sq})`],
        `This is a difference of two squares, a² − b² = (a − b)(a + b), so x² − ${sq} = (x − ${k})(x + ${k}).`,
      );
    }
    const g = r.int(2, 6);
    const p = r.int(1, 5);
    const q = nonZero(r, -7, 7);
    if (gcd(p, q) !== 1) return null;
    return textItem(
      `Factorise ${quad(g * p, g * q, 0)} completely.`,
      `${g}x(${lin(p, q)})`,
      [
        `${g}(${quad(p, q, 0)})`,
        `x(${lin(g * p, g * q)})`,
        `${g}x(${lin(p, g * q)})`,
        `${g * p}x(${lin(1, q)})`,
      ],
      `The highest common factor of both terms is ${g}x, so ${quad(g * p, g * q, 0)} = ${g}x(${lin(p, q)}). Taking out only ${g} or only x leaves a common factor inside the bracket.`,
    );
  }),
  gen("evaluate", (r) => {
    const a = nonZero(r, -6, 6);
    const b = nonZero(r, -6, 6);
    const p = nonZero(r, -5, 5);
    const q = nonZero(r, -5, 5);
    const c = r.int(-9, 9);
    const expr = terms([
      [p, "a²"],
      [-q, "b"],
      [c, ""],
    ]);
    const t1 = p * a * a;
    const t2 = -q * b;
    const ans = t1 + t2 + c;
    const parts = c === 0 ? `${n(t1)} and ${n(t2)}` : `${n(t1)}, ${n(t2)} and ${n(c)}`;
    return numItem({
      q: `Evaluate ${expr} when a = ${n(a)} and b = ${n(b)}.`,
      ans,
      wrong: [-t1 + t2 + c, t1 - t2 + c, 2 * p * a + t2 + c, (p * a) ** 2 + t2 + c],
      why: `Substitute a = ${n(a)} and b = ${n(b)}. Since ${paren(a)}² = ${n(a * a)}, the terms are ${parts}, which add up to ${n(ans)}.`,
    });
  }),
  gen("like-terms", (r) => {
    const a1 = nonZero(r, -9, 9);
    const b1 = nonZero(r, -9, 9);
    const a2 = nonZero(r, -9, 9);
    const b2 = nonZero(r, -9, 9);
    const expr = terms([
      [a1, "x"],
      [b1, "y"],
      [a2, "x"],
      [b2, "y"],
    ]);
    const ans = terms([
      [a1 + a2, "x"],
      [b1 + b2, "y"],
    ]);
    return textItem(
      `Simplify ${expr}.`,
      ans,
      [
        terms([
          [a1 - a2, "x"],
          [b1 - b2, "y"],
        ]),
        terms([
          [a1 + a2, "x"],
          [b1 - b2, "y"],
        ]),
        terms([[a1 + a2 + b1 + b2, "xy"]]),
        terms([
          [a1 + b1, "x"],
          [a2 + b2, "y"],
        ]),
      ],
      `Collect like terms: (${n(a1)} ${signed(a2)})x + (${n(b1)} ${signed(b2)})y = ${ans}.`,
    );
  }),
  gen("fractions", (r) => {
    const a = r.int(1, 9);
    const b = r.int(2, 9);
    const c = r.int(1, 9);
    const d = r.int(2, 9);
    const op = r.pick(["+", "−", "×", "÷"] as const);
    const q = `Calculate ${a}/${b} ${op} ${c}/${d}. Give the answer in lowest terms.`;
    if (op === "+") {
      return fracItem({
        q,
        ans: [a * d + c * b, b * d],
        wrong: [
          [a + c, b + d],
          [a * d + c * b, b + d],
          [a + c, b * d],
        ],
        why: `Use a common denominator: ${a}/${b} + ${c}/${d} = (${a * d} + ${c * b})/${b * d} = ${frac(a * d + c * b, b * d)}.`,
      });
    }
    if (op === "−") {
      return fracItem({
        q,
        ans: [a * d - c * b, b * d],
        wrong: [
          [a - c, b - d],
          [a * d - c * b, b + d],
          [a * d + c * b, b * d],
        ],
        why: `Use a common denominator: ${a}/${b} − ${c}/${d} = (${a * d} − ${c * b})/${b * d} = ${frac(a * d - c * b, b * d)}.`,
      });
    }
    if (op === "×") {
      return fracItem({
        q,
        ans: [a * c, b * d],
        wrong: [
          [a * d, b * c],
          [a + c, b + d],
          [a * c, b + d],
        ],
        why: `Multiply the numerators and the denominators: (${a} × ${c})/(${b} × ${d}) = ${frac(a * c, b * d)}.`,
      });
    }
    return fracItem({
      q,
      ans: [a * d, b * c],
      wrong: [
        [a * c, b * d],
        [b * c, a * d],
        [a + d, b + c],
      ],
      why: `Dividing by ${c}/${d} means multiplying by ${d}/${c}: (${a} × ${d})/(${b} × ${c}) = ${frac(a * d, b * c)}.`,
    });
  }),
  gen("percent", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const p = r.pick([5, 10, 12, 15, 20, 25, 30, 40, 75]);
      const N = r.int(2, 40) * 20;
      const ans = (p * N) / 100;
      return numItem({
        q: `What is ${p}% of ${n(N)}?`,
        ans,
        wrong: [N / p, (p * N) / 10, N - ans, p + N / 100],
        why: `${p}% of ${n(N)} = ${p}/100 × ${n(N)} = ${n(ans)}.`,
      });
    }
    if (type === 1) {
      const old = r.int(10, 80) * 100;
      const change = r.pick([-40, -25, -20, -10, -5, 5, 10, 12, 15, 20, 25, 50]);
      const next = (old * (100 + change)) / 100;
      return numItem({
        q: `The price of a bag of teff changed from ${n(old)} birr to ${n(next)} birr. What was the percentage change?`,
        ans: change,
        format: (x) => `${x > 0 ? "+" : ""}${num(x)}%`,
        wrong: [((next - old) / next) * 100, (next / old) * 100, next - old, -change],
        why: `Percentage change = (new − old) ÷ old × 100 = (${n(next)} − ${n(old)}) ÷ ${n(old)} × 100 = ${num(change)}%.`,
      });
    }
    const p = r.pick([10, 15, 20, 25, 50]);
    const original = r.int(4, 40) * 20;
    const after = (original * (100 + p)) / 100;
    return numItem({
      q: `After a ${p}% increase, a radio costs ${n(after)} birr. What did it cost before the increase?`,
      ans: original,
      format: (x) => money(x),
      wrong: [(after * (100 - p)) / 100, after - p, (after * 100) / (100 - p), after / p],
      why: `The new price is ${100 + p}% of the old one, so the old price = ${n(after)} ÷ ${num((100 + p) / 100)} = ${n(original)} birr. Taking ${p}% off the new price is a common mistake.`,
    });
  }),
  gen("ratio-share", (r) => {
    const a = r.int(1, 7);
    let b = r.int(1, 7);
    if (a === b) b = a + 1;
    const k = r.int(2, 30) * 10;
    const total = (a + b) * k;
    const [first, second] = r.pick(NAMES);
    const askFirst = r.next() < 0.5;
    const mine = askFirst ? a : b;
    const theirs = askFirst ? b : a;
    const share = mine * k;
    return numItem({
      q: `${n(total)} birr is shared between ${first} and ${second} in the ratio ${a} : ${b}. How much does ${askFirst ? first : second} receive?`,
      ans: share,
      format: (x) => money(x),
      wrong: [theirs * k, total / 2, total / (a + b), (total * mine) / theirs],
      why: `There are ${a} + ${b} = ${a + b} equal parts, so one part is ${n(total)} ÷ ${a + b} = ${n(k)} birr. ${askFirst ? first : second} gets ${mine} parts: ${n(share)} birr.`,
    });
  }),
  gen("radicals", (r) => {
    if (r.next() < 0.6) {
      const s = r.pick([2, 3, 5, 6, 7, 10]);
      const k = r.int(2, 9);
      const ans = surd(k, s);
      return textItem(
        `Simplify √${k * k * s}.`,
        ans,
        [`${k * k}√${s}`, `${k}√${k * s}`, `${s}√${k}`, `${k + 1}√${s}`],
        `${k * k * s} = ${k * k} × ${s} and √${k * k} = ${k}, so √${k * k * s} = ${ans}.`,
      );
    }
    const s = r.pick([2, 3, 5]);
    const a = r.int(2, 5);
    const b = r.int(2, 6);
    const ans = surd(a + b, s);
    return textItem(
      `Simplify √${a * a * s} + √${b * b * s}.`,
      ans,
      [`√${(a * a + b * b) * s}`, surd(a * b, s), surd(a + b, 2 * s), surd(a + b + 1, s)],
      `√${a * a * s} = ${surd(a, s)} and √${b * b * s} = ${surd(b, s)}. Surds with the same root add just as like terms do: ${ans}.`,
    );
  }),
  gen("standard-form", (r) => {
    const m1 = r.int(11, 49) / 10;
    const m2 = r.int(11, 29) / 10;
    const e1 = r.int(2, 6);
    const e2 = r.int(2, 5);
    const product = m1 * m2;
    const big = product >= 10;
    const exponent = big ? e1 + e2 + 1 : e1 + e2;
    const mant = big ? product / 10 : product;
    const show = (m: number, e: number) => `${num(m, 4)} × 10${sup(e)}`;
    const shift = big
      ? ` That is ${num(product, 4)} × 10${sup(e1 + e2)}; moving the decimal point gives ${show(mant, exponent)}.`
      : "";
    return textItem(
      `Calculate (${num(m1)} × 10${sup(e1)}) × (${num(m2)} × 10${sup(e2)}). Give the answer in standard form.`,
      show(mant, exponent),
      [
        show(mant, e1 * e2),
        show(mant, exponent + 1),
        show(mant, exponent - 1),
        show(m1 + m2, exponent),
      ],
      `Multiply the numbers and add the powers of ten: ${num(m1)} × ${num(m2)} = ${num(product, 4)} and 10${sup(e1)} × 10${sup(e2)} = 10${sup(e1 + e2)}.${shift} The answer is ${show(mant, exponent)}.`,
    );
  }),
  gen("order-of-operations", (r) => {
    const a = r.int(2, 20);
    const b = r.int(2, 9);
    const c = r.int(2, 9);
    const e = r.int(2, 6);
    const d = r.int(2, 9);
    const ans = a + b * c - d;
    return numItem({
      q: `Evaluate ${a} + ${b} × ${c} − ${d * e} ÷ ${e}.`,
      ans,
      wrong: [((a + b) * c - d * e) / e, (a + b) * c - d, a + b * (c - d), a + b * c + d],
      why: `Multiplication and division come before addition and subtraction: ${b} × ${c} = ${b * c} and ${d * e} ÷ ${e} = ${d}, so ${a} + ${b * c} − ${d} = ${n(ans)}.`,
    });
  }),
];

/* ───────────────────────── ch-2 Linear Equations & Inequalities ───────────────────────── */

const equationsFacts: FactRow[] = [
  ["a linear equation", "an equation in which the variable appears only to the first power"],
  ["the solution of an equation", "a value of the variable that makes the equation true"],
  [
    "equivalent equations",
    "equations that have exactly the same solutions",
    "2x = 8 and x + 1 = 5 are both true only when x = 4.",
  ],
  ["an inequality", "a statement comparing two expressions with <, >, ≤ or ≥"],
  [
    "a system of linear equations",
    "two or more linear equations in the same variables that are solved together",
  ],
  ["a consistent system", "a system of equations that has at least one solution"],
  [
    "an inconsistent system",
    "a system of equations that has no solution, like two parallel lines",
    "x + y = 3 and x + y = 5 can never both be true.",
  ],
  [
    "the slope of a line",
    "the change in y divided by the change in x between any two points on the line",
  ],
  ["the y-intercept", "the point where a line crosses the y-axis, found by putting x = 0"],
  ["parallel lines", "lines in the same plane that never meet and have equal slopes"],
  [
    "perpendicular lines",
    "lines that meet at a right angle; when neither is vertical, their slopes multiply to −1",
  ],
  [
    "the substitution method",
    "solving a system by solving one equation for one variable and putting that expression into the other",
  ],
  [
    "the elimination method",
    "solving a system by adding or subtracting the equations to remove one variable",
  ],
  ["interval notation", "writing a set of numbers with brackets and endpoints, such as (2, 5]"],
];

/**
 * Age puzzles [k, m, daughter, years]: a mother is k times as old as her daughter, and in
 * `years` years she will be m times as old. Only whole-number answers with realistic ages
 * (mother at least 18 years older, at most 60) are kept.
 */
const AGE_PUZZLES: ReadonlyArray<readonly [number, number, number, number]> = (() => {
  const out: Array<readonly [number, number, number, number]> = [];
  for (const k of [3, 4, 5]) {
    for (const m of [2, 3]) {
      if (m >= k) continue;
      for (let s = 4; s <= 15; s++) {
        const t = (s * (k - m)) / (m - 1);
        if (Number.isInteger(t) && t >= 2 && t <= 30 && k * s - s >= 18 && k * s <= 60)
          out.push([k, m, s, t]);
      }
    }
  }
  return out;
})();

const equationsGens: Generator[] = [
  gen("solve-linear", (r) => {
    const x = r.int(-12, 15);
    const a = nonZero(r, -9, 9);
    if (a === 1) return null;
    const b = nonZero(r, -20, 20);
    const c = a * x + b;
    return numItem({
      q: `Solve ${lin(a, b)} = ${n(c)}.`,
      ans: x,
      wrong: [(c + b) / a, (c - b) * a, c / a - b, -x],
      why: `${coef(a, "x")} = ${n(c)} ${signed(-b)} = ${n(c - b)}, so x = ${n(c - b)} ÷ ${paren(a)} = ${n(x)}.`,
    });
  }),
  gen("both-sides", (r) => {
    const x = r.int(-10, 12);
    const a = nonZero(r, -8, 9);
    const c = nonZero(r, -8, 9);
    if (a === c) return null;
    const b = r.int(-15, 15);
    const d = (a - c) * x + b;
    return numItem({
      q: `Solve ${lin(a, b)} = ${lin(c, d)}.`,
      ans: x,
      wrong: [(d - b) / (a + c), (d + b) / (a - c), (b - d) / (a - c), x + 1],
      why: `Collect the x-terms on one side and the numbers on the other: ${coef(a - c, "x")} = ${n(d - b)}, so x = ${n(d - b)} ÷ ${paren(a - c)} = ${n(x)}.`,
    });
  }),
  gen("system", (r) => {
    const x = r.int(-6, 8);
    const y = r.int(-6, 8);
    const a1 = nonZero(r, -4, 5);
    const b1 = nonZero(r, -4, 5);
    const a2 = nonZero(r, -4, 5);
    const b2 = nonZero(r, -4, 5);
    if (a1 * b2 - a2 * b1 === 0) return null;
    const c1 = a1 * x + b1 * y;
    const c2 = a2 * x + b2 * y;
    const eq = (a: number, b: number, c: number) =>
      `${terms([
        [a, "x"],
        [b, "y"],
      ])} = ${n(c)}`;
    const sol = (p: number, q: number) => `x = ${n(p)}, y = ${n(q)}`;
    return textItem(
      `Solve the system: ${eq(a1, b1, c1)} and ${eq(a2, b2, c2)}.`,
      sol(x, y),
      [sol(y, x), sol(-x, y), sol(x, -y), sol(x + 1, y - 1)],
      `Elimination or substitution gives x = ${n(x)}, y = ${n(y)}. Check: ${n(a1)} × ${paren(x)} + ${paren(b1)} × ${paren(y)} = ${n(c1)} and ${n(a2)} × ${paren(x)} + ${paren(b2)} × ${paren(y)} = ${n(c2)}.`,
    );
  }),
  gen("inequality", (r) => {
    const t = r.int(-8, 10);
    const a = nonZero(r, -6, 6);
    const b = r.int(-12, 12);
    const c = a * t + b;
    const ops = ["<", "≤", ">", "≥"] as const;
    const op = r.pick(ops);
    const flip: Record<(typeof ops)[number], (typeof ops)[number]> = {
      "<": ">",
      "≤": "≥",
      ">": "<",
      "≥": "≤",
    };
    const result = a < 0 ? flip[op] : op;
    const wrongDir = a < 0 ? op : flip[op];
    // "Solve x > 4." has nothing to solve.
    if (a === 1 && b === 0) return null;
    const isolate = `${b > 0 ? `Subtracting ${n(b)} from` : `Adding ${n(-b)} to`} both sides gives`;
    return textItem(
      `Solve ${lin(a, b)} ${op} ${n(c)}.`,
      `x ${result} ${n(t)}`,
      [
        `x ${wrongDir} ${n(t)}`,
        `x ${result} ${n(-t)}`,
        `x ${wrongDir} ${n(-t)}`,
        `x ${result} ${n(t + 1)}`,
      ],
      a === 1
        ? `${isolate} x ${result} ${n(t)}. Adding or subtracting the same number on both sides keeps the direction of the inequality.`
        : a < 0
          ? `${coef(a, "x")} ${op} ${n(c - b)}. Dividing both sides by the negative number ${n(a)} reverses the inequality sign: x ${result} ${n(t)}.`
          : `${coef(a, "x")} ${op} ${n(c - b)}. Dividing both sides by ${n(a)} keeps the direction: x ${result} ${n(t)}.`,
    );
  }),
  gen("ages", (r) => {
    const [k, m, s, t] = r.pick(AGE_PUZZLES);
    const mother = k * s;
    return numItem({
      q: `A mother is ${k} times as old as her daughter. In ${t} years she will be ${m} times as old as her daughter. How old is the daughter now?`,
      ans: s,
      unit: "years",
      wrong: [mother, t, s + t, s + 2],
      why: `Let the daughter be d years old: ${k}d + ${t} = ${m}(d + ${t}), so ${k - m}d = ${(m - 1) * t} and d = ${s}. Check: ${mother} + ${t} = ${mother + t} = ${m} × ${s + t}.`,
    });
  }),
  gen("tickets", (r) => {
    const adult = r.int(5, 12) * 10;
    const student = r.int(2, 6) * 10;
    if (student >= adult) return null;
    const A = r.int(20, 120);
    const S = r.int(20, 150);
    const T = A + S;
    const R = A * adult + S * student;
    return numItem({
      q: `A school play sold ${T} tickets for a total of ${n(R)} birr. Adult tickets cost ${adult} birr and student tickets ${student} birr. How many adult tickets were sold?`,
      ans: A,
      wrong: [S, Math.round(T / 2), Math.round(R / adult), A + 10],
      why: `Let a be the number of adult tickets: ${adult}a + ${student}(${T} − a) = ${n(R)}, so ${adult - student}a = ${n(R - student * T)} and a = ${A}. (There were ${S} student tickets.)`,
    });
  }),
  gen("standard-to-slope", (r) => {
    const a = nonZero(r, -6, 6);
    const b = nonZero(r, -6, 6);
    const c = r.int(-24, 24);
    const eq = `${terms([
      [a, "x"],
      [b, "y"],
    ])} = ${n(c)}`;
    if (r.next() < 0.5) {
      return fracItem({
        q: `What is the slope of the line ${eq}?`,
        ans: [-a, b],
        wrong: [
          [a, b],
          [-b, a],
          [c, b],
        ],
        why: `Write the line as y = mx + c. For ax + by = c the slope is −a/b; here a = ${n(a)} and b = ${n(b)}, so the slope is ${frac(-a, b)}.`,
      });
    }
    // With y's coefficient 1 the answer would be the number already on the right-hand side.
    if (b === 1) return null;
    return fracItem({
      q: `At what value of y does the line ${eq} cross the y-axis?`,
      ans: [c, b],
      wrap: (f) => `y = ${f}`,
      wrong: [
        [c, a],
        [-c, b],
        [-a, b],
      ],
      why: `On the y-axis x = 0, so ${coef(b, "y")} = ${n(c)} and y = ${frac(c, b)}.`,
    });
  }),
  gen("absolute-value", (r) => {
    const a = nonZero(r, -9, 9);
    const b = r.int(1, 12);
    const pair = (p: number, q: number) => `x = ${n(Math.min(p, q))} or x = ${n(Math.max(p, q))}`;
    const inner = minusConst(a);
    return textItem(
      `Solve |${inner}| = ${b}.`,
      pair(a - b, a + b),
      [`x = ${n(a + b)} only`, pair(-a - b, -a + b), pair(-b, b), `x = ${n(a - b)} only`],
      `|${inner}| = ${b} means ${inner} = ${b} or ${inner} = ${MINUS}${b}, so ${pair(a - b, a + b)}. An absolute-value equation with a positive right side has two solutions.`,
    );
  }),
  gen("compound-inequality", (r) => {
    const lo = r.int(-6, 4);
    const hi = lo + r.int(2, 8);
    const k = r.pick([2, 3, 4]);
    const b = nonZero(r, -9, 9);
    const L = k * lo + b;
    const H = k * hi + b;
    const step = b > 0 ? `Subtract ${b} from` : `Add ${-b} to`;
    return textItem(
      `Solve ${n(L)} < ${lin(k, b)} ≤ ${n(H)}.`,
      `${n(lo)} < x ≤ ${n(hi)}`,
      [
        `${n(lo)} ≤ x < ${n(hi)}`,
        `${n(L - b)} < x ≤ ${n(H - b)}`,
        `${n(lo)} < x ≤ ${n(hi + 1)}`,
        `${n(lo - 1)} < x ≤ ${n(hi)}`,
      ],
      `${step} every part: ${n(L - b)} < ${k}x ≤ ${n(H - b)}. Divide every part by ${k}: ${n(lo)} < x ≤ ${n(hi)}.`,
    );
  }),
  gen("perpendicular", (r) => {
    const p = nonZero(r, -6, 6);
    const q = r.int(1, 6);
    if (r.next() < 0.5) {
      return fracItem({
        q: `A line has slope ${frac(p, q)}. What is the slope of a line perpendicular to it?`,
        ans: [-q, p],
        wrong: [
          [p, q],
          [-p, q],
          [q, p],
        ],
        why: `Perpendicular slopes multiply to −1, so the slope is −1 ÷ ${frac(p, q)} = ${frac(-q, p)}: flip the fraction and change the sign.`,
      });
    }
    return fracItem({
      q: `A line has slope ${frac(p, q)}. What is the slope of a line parallel to it?`,
      ans: [p, q],
      wrong: [
        [-q, p],
        [q, p],
        [-p, q],
      ],
      why: `Parallel lines have equal slopes, so the slope is ${frac(p, q)}.`,
    });
  }),
  gen("point-in-region", (r) => {
    const m = nonZero(r, -3, 3);
    const b = r.int(-5, 5);
    const op = r.pick([">", "<"] as const);
    const holds = (x: number, y: number) => (op === ">" ? y > m * x + b : y < m * x + b);
    const point = (want: boolean): readonly [number, number] | null => {
      for (let i = 0; i < 30; i++) {
        const x = r.int(-5, 5);
        const y = r.int(-9, 9);
        if (y !== m * x + b && holds(x, y) === want) return [x, y];
      }
      return null;
    };
    const show = ([x, y]: readonly [number, number]) => `(${n(x)}, ${n(y)})`;
    const answer = point(true);
    const others = [point(false), point(false), point(false)];
    if (!answer || others.some((p) => !p)) return null;
    const [ax, ay] = answer;
    return textItem(
      `Which point satisfies y ${op} ${lin(m, b)}?`,
      show(answer),
      others.map((p) => show(p as readonly [number, number])),
      `For ${show(answer)}: ${lin(m, b)} = ${n(m * ax + b)} at x = ${n(ax)}, and ${n(ay)} ${op} ${n(m * ax + b)}, so the inequality holds. Each of the other points fails the same check.`,
    );
  }),
  gen("consecutive", (r) => {
    const start = r.int(-20, 60);
    if (r.next() < 0.5) {
      const sum = 3 * start + 3;
      return numItem({
        q: `The sum of three consecutive integers is ${n(sum)}. What is the smallest of them?`,
        ans: start,
        wrong: [start + 1, start - 1, start + 2, sum / 2],
        why: `n + (n + 1) + (n + 2) = 3n + 3 = ${n(sum)}, so n = ${n(start)}. The integers are ${n(start)}, ${n(start + 1)} and ${n(start + 2)}.`,
      });
    }
    const even = 2 * Math.round(start / 2);
    const sum = 2 * even + 2;
    return numItem({
      q: `The sum of two consecutive even integers is ${n(sum)}. What is the larger one?`,
      ans: even + 2,
      wrong: [even, sum / 2, even + 4, even - 2],
      why: `n + (n + 2) = 2n + 2 = ${n(sum)}, so n = ${n(even)} and the larger one is ${n(even + 2)}.`,
    });
  }),
];

/* ───────────────────────── ch-3 Functions in Social Context ───────────────────────── */

const socialFunctionsFacts: FactRow[] = [
  [
    "fixed cost",
    "a cost that does not change with the number of units produced",
    "The monthly rent for a tailoring workshop.",
  ],
  [
    "variable cost",
    "a cost that rises with each additional unit produced",
    "The flour used for each loaf of bread.",
  ],
  ["total revenue", "the price per unit multiplied by the number of units sold"],
  ["profit", "total revenue minus total cost"],
  [
    "the break-even point",
    "the level of output at which total revenue equals total cost, so profit is zero",
  ],
  [
    "a demand function",
    "a rule giving the quantity buyers want at each price, usually falling as the price rises",
  ],
  [
    "a supply function",
    "a rule giving the quantity sellers offer at each price, usually rising as the price rises",
  ],
  ["a linear function", "a function whose graph is a straight line, of the form f(x) = mx + b"],
  [
    "the rate of change",
    "how much the output changes for each one-unit change in the input; the slope of a linear function",
    "A taxi fare rises by 12 birr for every extra kilometre.",
  ],
  [
    "exponential growth",
    "growth by the same percentage in each period, so the amount increases faster and faster",
    "A town's population grows by 3% every year.",
  ],
  [
    "straight-line depreciation",
    "reducing an asset's value by the same amount every year",
    "A 60,000 birr machine loses 10,000 birr of value each year.",
  ],
  ["simple interest", "interest calculated only on the original amount borrowed or saved"],
  [
    "compound interest",
    "interest calculated on the original amount plus the interest already earned",
  ],
  [
    "the practical domain of a function",
    "the input values that make sense in the real situation being modelled",
    "The number of buses a company runs can only be a whole number from 0 up to the size of its fleet.",
  ],
];

const socialFunctionsGens: Generator[] = [
  gen("linear-cost", (r) => {
    const F = r.int(5, 60) * 50;
    const v = r.int(2, 30);
    const q = r.int(10, 200);
    const item = r.pick(["loaves of bread", "notebooks", "pairs of sandals", "baskets"]);
    const C = F + v * q;
    return numItem({
      q: `A small business's daily cost of making q ${item} is C(q) = ${n(F)} + ${v}q birr. What is the cost of making ${q} ${item}?`,
      ans: C,
      unit: "birr",
      wrong: [v * q, (F + v) * q, F + v + q, F * q],
      why: `C(${q}) = ${n(F)} + ${v} × ${q} = ${n(F)} + ${n(v * q)} = ${n(C)} birr.`,
    });
  }),
  gen("profit", (r) => {
    const F = r.int(10, 80) * 50;
    const v = r.int(5, 40);
    const p = v + r.int(5, 40);
    const q = r.int(50, 400);
    const profit = (p - v) * q - F;
    return numItem({
      q: `A cooperative sells baskets for ${p} birr each. Each basket costs ${v} birr to make, and fixed costs are ${n(F)} birr. What is the profit from making and selling ${q} baskets?`,
      ans: profit,
      unit: "birr",
      wrong: [p * q, (p - v) * q, p * q - F, (p + v) * q - F],
      why: `Profit = revenue − cost = ${p} × ${q} − (${n(F)} + ${v} × ${q}) = ${n(p * q)} − ${n(F + v * q)} = ${n(profit)} birr.${profit < 0 ? " A negative profit is a loss." : ""}`,
    });
  }),
  gen("break-even", (r) => {
    const margin = r.int(5, 40);
    const v = r.int(5, 60);
    const p = v + margin;
    const units = r.int(20, 300);
    const F = margin * units;
    return numItem({
      q: `A workshop has fixed costs of ${n(F)} birr. Each item costs ${v} birr to make and sells for ${p} birr. How many items must it sell to break even?`,
      ans: units,
      unit: "items",
      wrong: [Math.round(F / p), Math.round(F / v), Math.round((F + v) / p), units * 2],
      why: `Each item adds ${p} − ${v} = ${margin} birr towards the fixed costs, so the break-even quantity is ${n(F)} ÷ ${margin} = ${n(units)} items.`,
    });
  }),
  gen("simple-interest", (r) => {
    const P = r.int(2, 50) * 1000;
    const rate = r.pick([3, 4, 5, 6, 7, 8, 9, 10, 12]);
    const t = r.int(2, 6);
    const I = (P * rate * t) / 100;
    if (r.next() < 0.5) {
      return numItem({
        q: `${n(P)} birr is saved at ${rate}% simple interest per year. How much interest is earned in ${t} years?`,
        ans: I,
        format: (x) => money(x),
        wrong: [(P * rate) / 100, P * (1 + rate / 100) ** t - P, P + I, (P * rate * t) / 10],
        why: `I = P × r × t = ${n(P)} × ${rate}/100 × ${t} = ${n(I)} birr.`,
      });
    }
    return numItem({
      q: `${n(P)} birr is saved at ${rate}% simple interest per year. What is the total amount after ${t} years?`,
      ans: P + I,
      format: (x) => money(x),
      wrong: [I, P * (1 + rate / 100) ** t, P + (P * rate) / 100, P * rate * t],
      why: `Interest = ${n(P)} × ${rate}/100 × ${t} = ${n(I)} birr, so the total is ${n(P)} + ${n(I)} = ${n(P + I)} birr.`,
    });
  }),
  gen("compound-interest", (r) => {
    const P = r.int(1, 20) * 1000;
    const rate = r.pick([5, 6, 8, 10, 12]);
    const t = r.int(2, 4);
    const A = P * (1 + rate / 100) ** t;
    return numItem({
      q: `${n(P)} birr is invested at ${rate}% per year, compounded annually. What is it worth after ${t} years?`,
      ans: A,
      format: (x) => money(x),
      wrong: [
        P * (1 + (rate * t) / 100),
        P * (1 + rate / 100) ** (t - 1),
        P * (1 + rate / 100) ** (t + 1),
        P * (1 + rate / 100) * t,
      ],
      why: `A = P(1 + r)ᵗ = ${n(P)} × ${num(1 + rate / 100)}${sup(t)} = ${money(A)}. Simple interest would give only ${money(P * (1 + (rate * t) / 100))}.`,
    });
  }),
  gen("depreciation", (r) => {
    const life = r.int(4, 10);
    const yearly = r.int(2, 20) * 1000;
    const salvage = r.int(0, 10) * 1000;
    const cost = salvage + yearly * life;
    const t = r.int(1, life - 1);
    const value = cost - yearly * t;
    return numItem({
      q: `A machine bought for ${n(cost)} birr has a useful life of ${life} years and a scrap value of ${n(salvage)} birr. Using straight-line depreciation, what is its value after ${t} years?`,
      ans: value,
      format: (x) => money(x),
      wrong: [cost - (cost / life) * t, yearly * t, cost - yearly, salvage + yearly * t],
      why: `Yearly depreciation = (${n(cost)} − ${n(salvage)}) ÷ ${life} = ${n(yearly)} birr. After ${t} years: ${n(cost)} − ${t} × ${n(yearly)} = ${n(value)} birr.`,
    });
  }),
  gen("population-growth", (r) => {
    const P0 = r.int(10, 90) * 1000;
    const rate = r.pick([2, 2.5, 3, 4, 5]);
    const t = r.int(2, 4);
    const P = Math.round(P0 * (1 + rate / 100) ** t);
    return numItem({
      q: `A town of ${n(P0)} people grows by ${num(rate)}% each year. About how many people will live there after ${t} years?`,
      ans: P,
      format: (x) => n(Math.round(x)),
      wrong: [
        P0 * (1 + (rate * t) / 100),
        P0 * (1 + rate / 100) ** (t - 1),
        P0 * (1 + rate / 100) ** (t + 1),
        P0 * (1 + rate / 10) ** t,
      ],
      why: `P = P₀(1 + r)ᵗ = ${n(P0)} × ${num(1 + rate / 100, 4)}${sup(t)} ≈ ${n(P)}.`,
    });
  }),
  gen("demand", (r) => {
    const b = r.int(2, 10);
    const pMax = r.int(10, 60);
    const a = b * pMax;
    const type = r.int(0, 2);
    const rule = `Q = ${n(a)} − ${b}P`;
    if (type === 0) {
      const P = r.int(1, pMax - 1);
      return numItem({
        q: `The demand for a product is ${rule}, where P is the price in birr. How many units are demanded at a price of ${P} birr?`,
        ans: a - b * P,
        unit: "units",
        wrong: [a + b * P, a - P, b * P, a - b - P],
        why: `Q = ${n(a)} − ${b} × ${P} = ${n(a - b * P)} units.`,
      });
    }
    if (type === 1) {
      return numItem({
        q: `The demand for a product is ${rule}, where P is the price in birr. At what price does the quantity demanded fall to zero?`,
        ans: pMax,
        unit: "birr",
        wrong: [a, a / 2, pMax / 2, a * b],
        why: `Set Q = 0: ${n(a)} − ${b}P = 0, so P = ${n(a)} ÷ ${b} = ${pMax} birr.`,
      });
    }
    return numItem({
      q: `The demand for a product is ${rule}, where P is the price in birr. Revenue is R = P × Q. Which price gives the greatest revenue?`,
      ans: pMax / 2,
      unit: "birr",
      wrong: [pMax, a / 2, pMax / 4, (pMax * 3) / 4],
      why: `R = P(${n(a)} − ${b}P) = ${n(a)}P − ${b}P². This parabola is highest halfway between its zeros P = 0 and P = ${pMax}, at P = ${num(pMax / 2)} birr.`,
    });
  }),
  gen("taxi-fare", (r) => {
    const base = r.int(2, 10) * 10;
    const rate = r.int(8, 30);
    if (r.next() < 0.5) {
      const km = r.int(2, 25);
      return numItem({
        q: `A taxi charges a fixed ${base} birr plus ${rate} birr per kilometre. What is the fare for a ${km} km trip?`,
        ans: base + rate * km,
        unit: "birr",
        wrong: [(base + rate) * km, rate * km, base * km + rate, base + rate + km],
        why: `Fare = ${base} + ${rate} × ${km} = ${n(base + rate * km)} birr.`,
      });
    }
    const k1 = r.int(2, 8);
    const k2 = k1 + r.int(2, 10);
    const f1 = base + rate * k1;
    const f2 = base + rate * k2;
    return numItem({
      q: `A ${k1} km taxi trip costs ${f1} birr and a ${k2} km trip costs ${f2} birr. If the fare is a linear function of distance, what is the charge per kilometre?`,
      ans: rate,
      unit: "birr",
      wrong: [f2 / k2, (f2 - f1) / k2, (f1 + f2) / (k1 + k2), f2 - f1],
      why: `Rate of change = (${f2} − ${f1}) ÷ (${k2} − ${k1}) = ${f2 - f1} ÷ ${k2 - k1} = ${rate} birr per km.`,
    });
  }),
  gen("vat", (r) => {
    const price = r.int(4, 200) * 20;
    const withVat = (price * 115) / 100;
    if (r.next() < 0.5) {
      return numItem({
        q: `A phone costs ${n(price)} birr before VAT. What does it cost with 15% VAT added?`,
        ans: withVat,
        format: (x) => money(x),
        wrong: [(price * 15) / 100, price + 15, (price * 85) / 100, (price * 100) / 85],
        why: `Price with VAT = ${n(price)} × 1.15 = ${money(withVat)}.`,
      });
    }
    return numItem({
      q: `A receipt shows ${money(withVat)} including 15% VAT. What was the price before VAT?`,
      ans: price,
      format: (x) => money(x),
      wrong: [(withVat * 85) / 100, withVat - 15, (withVat * 15) / 100, withVat / 1.5],
      why: `The receipt total is 115% of the price, so the price = ${money(withVat)} ÷ 1.15 = ${money(price)}. Taking 15% off the total is a common mistake.`,
    });
  }),
  gen("inverse-in-context", (r) => {
    const C = r.int(-10, 45);
    const F = (C * 9) / 5 + 32;
    return numItem({
      q: `Temperature in °F is F = 1.8C + 32, where C is the temperature in °C. What Celsius temperature gives ${num(F, 6)} °F?`,
      ans: C,
      unit: "°C",
      wrong: [(F + 32) / 1.8, F / 1.8 - 32, 1.8 * F + 32, (F - 32) * 1.8],
      why: `Solve for C: C = (F − 32) ÷ 1.8 = (${num(F, 6)} − 32) ÷ 1.8 = ${n(C)} °C.`,
    });
  }),
  gen("write-model", (r) => {
    const base = r.int(2, 20) * 10;
    const rate = r.pick([0.5, 1, 1.5, 2, 2.5, 3]);
    const [unit, v] = r.pick([
      ["minute of calls", "m"],
      ["megabyte of data", "d"],
      ["kilometre", "k"],
    ] as const);
    const model = (a: number, b: number) => `C = ${num(a)} + ${num(b)}${v}`;
    return textItem(
      `A plan costs ${base} birr per month plus ${num(rate)} birr per ${unit}. Which function gives the monthly cost C in birr for ${v} units?`,
      model(base, rate),
      [
        model(rate, base),
        `C = ${num(base + rate)}${v}`,
        `C = ${num(base)}${v} + ${num(rate)}${v}`,
        `C = ${num(base)} − ${num(rate)}${v}`,
      ],
      `The fixed ${base} birr is the constant term and ${num(rate)} birr per unit is the rate of change, so ${model(base, rate)}.`,
    );
  }),
];

/* ───────────────────────── ch-4 Descriptive Statistics ───────────────────────── */

const descriptiveFacts: FactRow[] = [
  ["the mean", "the sum of the values divided by the number of values"],
  ["the median", "the middle value when the data are put in order"],
  ["the mode", "the value that appears most often in a data set"],
  ["the range", "the largest value minus the smallest value"],
  ["the variance", "the average of the squared deviations from the mean (for a whole population)"],
  ["the standard deviation", "the square root of the variance, in the same units as the data"],
  ["a quartile", "one of the three values that divide ordered data into four equal parts"],
  ["the interquartile range", "the difference between the upper and lower quartiles, Q3 − Q1"],
  [
    "an outlier",
    "a value that lies far away from most of the other values",
    "One salary of 200,000 birr among salaries of about 8,000 birr.",
  ],
  [
    "a frequency distribution",
    "a table showing how many times each value or group of values occurs",
  ],
  ["a histogram", "a chart of grouped numerical data in which the bars touch"],
  [
    "positive skew",
    "a long tail to the right of a distribution, where the mean is usually greater than the median",
    "A few very high household incomes pull the mean income above the median.",
  ],
  ["a population", "the entire group that a study is about"],
  ["a sample", "a part of a population chosen to represent it"],
  [
    "the coefficient of variation",
    "the standard deviation divided by the mean, given as a percentage",
  ],
  ["a bimodal distribution", "a distribution with two clear peaks"],
];

/* ───────────────────────── ch-5 Probability Basics ───────────────────────── */

const probabilityFacts: FactRow[] = [
  [
    "an experiment",
    "an action or process whose result is uncertain",
    "Tossing a coin to see which side lands up.",
  ],
  ["an outcome", "one possible result of an experiment"],
  ["the sample space", "the set of all possible outcomes of an experiment"],
  ["an event", "a set of one or more outcomes of an experiment"],
  [
    "classical probability",
    "the number of favourable outcomes divided by the total number of equally likely outcomes",
  ],
  ["the complement of an event", "all the outcomes in which the event does not happen"],
  ["mutually exclusive events", "events that cannot happen at the same time"],
  ["independent events", "events where one happening does not change the probability of the other"],
  [
    "conditional probability",
    "the probability of an event given that another event has already happened",
  ],
  ["a permutation", "an arrangement of objects in which the order matters"],
  ["a combination", "a selection of objects in which the order does not matter"],
  [
    "a tree diagram",
    "a branching diagram that shows all the possible outcomes of a sequence of events",
  ],
  [
    "empirical probability",
    "a probability estimated from the relative frequency observed in repeated trials",
    "A coin lands heads 52 times in 100 tosses, so the estimate is 0.52.",
  ],
  [
    "the law of large numbers",
    "the tendency of relative frequencies to settle closer to the true probability as the number of trials grows",
  ],
  [
    "an impossible event",
    "an event whose probability is 0",
    "Rolling a 7 on an ordinary six-sided die.",
  ],
  [
    "a certain event",
    "an event whose probability is 1",
    "Rolling a number less than 7 on an ordinary six-sided die.",
  ],
];

/* ───────────────────────── ch-6 Data Interpretation ───────────────────────── */

const interpretationFacts: FactRow[] = [
  ["a bar chart", "a chart that compares categories using bars whose lengths show the values"],
  [
    "a pie chart",
    "a circle divided into sectors whose angles are proportional to each category's share",
  ],
  ["a line graph", "a graph that joins data points to show how a value changes over time"],
  [
    "a scatter plot",
    "a graph of paired data points used to look for a relationship between two variables",
  ],
  ["a two-way table", "a table that shows counts for two categorical variables at the same time"],
  [
    "a percentage point",
    "the unit for the simple difference between two percentages",
    "A rise from 10% to 12% is a rise of 2 of these.",
  ],
  [
    "an index number",
    "a value expressed relative to a base period that is set at 100",
    "Prices are 100 in the base year and 135 today, so they have risen by 35%.",
  ],
  ["a trend", "the general direction in which data move over time"],
  [
    "a positive correlation",
    "a relationship in which one variable tends to increase as the other increases",
    "Students who study more hours tend to score higher marks.",
  ],
  [
    "a negative correlation",
    "a relationship in which one variable tends to decrease as the other increases",
    "As the price of a product rises, fewer people buy it.",
  ],
  [
    "a truncated axis",
    "an axis that does not start at zero, which can make small differences look large",
  ],
  ["a pictogram", "a chart that uses repeated pictures or symbols to represent quantities"],
  [
    "primary data",
    "data collected first-hand by the researcher for a specific purpose",
    "A student surveys classmates about how they travel to school.",
  ],
  [
    "secondary data",
    "data collected earlier by someone else, such as census figures or published reports",
  ],
  [
    "correlation without causation",
    "two variables moving together without one causing the other",
    "Ice-cream sales and drowning cases both rise in hot weather.",
  ],
];

type DataTable = {
  title: string;
  unit: string;
  labels: readonly string[];
  lo: number;
  hi: number;
  step: number;
};

const TABLES: readonly DataTable[] = [
  {
    title: "A shop's teff sales in quintals",
    unit: "quintals",
    labels: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    lo: 4,
    hi: 40,
    step: 1,
  },
  {
    title: "Students enrolled in five departments",
    unit: "students",
    labels: ["Economics", "Sociology", "History", "Geography", "Law"],
    lo: 30,
    hi: 240,
    step: 5,
  },
  {
    title: "Visitors to a museum",
    unit: "visitors",
    labels: ["January", "February", "March", "April", "May"],
    lo: 100,
    hi: 900,
    step: 10,
  },
  {
    title: "Coffee exported by a cooperative in tonnes",
    unit: "tonnes",
    labels: ["2019", "2020", "2021", "2022", "2023"],
    lo: 20,
    hi: 160,
    step: 2,
  },
  {
    title: "Books borrowed from a school library",
    unit: "books",
    labels: ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5"],
    lo: 40,
    hi: 300,
    step: 5,
  },
];

function makeTable(r: Rng) {
  const table = r.pick(TABLES);
  const steps = Math.floor((table.hi - table.lo) / table.step);
  const values = table.labels.map(() => table.lo + r.int(0, steps) * table.step);
  const listing = table.labels.map((l, i) => `${l} ${n(values[i])}`).join(", ");
  const total = values.reduce((a, b) => a + b, 0);
  return { table, values, total, text: `${table.title}: ${listing}.` };
}

const ratioText = (p: number, q: number) => {
  const g = gcd(p, q);
  return `${n(p / g)} : ${n(q / g)}`;
};

const interpretationGens: Generator[] = [
  gen("table-total", (r) => {
    const { table, values, total, text } = makeTable(r);
    return numItem({
      q: `${text} What is the total?`,
      ans: total,
      unit: table.unit,
      wrong: [
        total - values[0],
        total - values[values.length - 1],
        Math.max(...values) * values.length,
        total + values[values.length - 1],
      ],
      why: `Add all five values: ${values.map(n).join(" + ")} = ${n(total)} ${table.unit}.`,
    });
  }),
  gen("table-extreme", (r) => {
    const { table, values, text } = makeTable(r);
    const max = Math.max(...values);
    const min = Math.min(...values);
    if (values.filter((v) => v === max).length > 1 || values.filter((v) => v === min).length > 1) {
      return null;
    }
    const askMax = r.next() < 0.5;
    const target = askMax ? max : min;
    const index = values.indexOf(target);
    return textItem(
      `${text} Which had the ${askMax ? "highest" : "lowest"} value?`,
      table.labels[index],
      table.labels.filter((_, i) => i !== index),
      `${table.labels[index]} has ${n(target)} ${table.unit}, the ${askMax ? "largest" : "smallest"} of the five values.`,
    );
  }),
  gen("table-share", (r) => {
    const { table, values, total, text } = makeTable(r);
    const i = r.int(0, values.length - 1);
    const share = (values[i] / total) * 100;
    return numItem({
      q: `${text} What percentage of the total does ${table.labels[i]} account for? Give the answer to one decimal place.`,
      ans: share,
      format: pct1,
      wrong: [
        (values[i] / Math.max(...values)) * 100,
        (values[i] / (total - values[i])) * 100,
        share * 2,
        share / 2,
      ],
      why: `${n(values[i])} ÷ ${n(total)} × 100 = ${pct1(share)}.`,
    });
  }),
  gen("table-change", (r) => {
    const { table, values, text } = makeTable(r);
    const i = r.int(0, values.length - 2);
    const j = i + 1;
    if (values[i] === values[j]) return null;
    const change = ((values[j] - values[i]) / values[i]) * 100;
    return numItem({
      q: `${text} What was the percentage change from ${table.labels[i]} to ${table.labels[j]}? Give the answer to one decimal place.`,
      ans: change,
      format: change1,
      wrong: [
        ((values[j] - values[i]) / values[j]) * 100,
        values[j] - values[i],
        -change,
        (values[j] / values[i]) * 100,
      ],
      why: `(new − old) ÷ old × 100 = (${n(values[j])} − ${n(values[i])}) ÷ ${n(values[i])} × 100 = ${change1(change)}.`,
    });
  }),
  gen("pie-angle", (r) => {
    const total = r.pick([120, 240, 360, 480, 600, 720, 960, 1200]);
    const value = (total / 24) * r.int(1, 12);
    const angle = (value / total) * 360;
    const what = r.pick([
      "students who walk to school",
      "households that use solar lamps",
      "people who answered 'yes'",
      "farmers who grow maize",
    ]);
    return numItem({
      q: `In a survey of ${n(total)} people, ${n(value)} were ${what}. What angle should this group have in a pie chart?`,
      ans: angle,
      format: (x) => `${num(x)}°`,
      wrong: [(value / total) * 100, (value / total) * 180, 360 - angle, angle / 2],
      why: `Angle = share × 360° = ${n(value)}/${n(total)} × 360° = ${num(angle)}°.`,
    });
  }),
  gen("pie-value", (r) => {
    const budget = r.int(4, 40) * 360;
    const angle = r.pick([30, 45, 60, 72, 90, 120, 135, 150, 180]);
    const item = r.pick(["rent", "food", "transport", "school fees", "savings"]);
    const value = (budget * angle) / 360;
    return numItem({
      q: `A family's monthly budget of ${n(budget)} birr is shown in a pie chart. The sector for ${item} has an angle of ${angle}°. How much is spent on ${item}?`,
      ans: value,
      format: (x) => money(x),
      wrong: [(budget * angle) / 100, budget / angle, budget - value, (budget * angle) / 180],
      why: `The ${item} sector is ${angle}/360 of the circle, so it gets ${angle}/360 of the budget: ${n(budget)} × ${angle}/360 = ${n(value)} birr.`,
    });
  }),
  gen("percentage-points", (r) => {
    const a = r.int(2, 40);
    let b = r.int(2, 60);
    if (a === b) b = a + 2;
    const what = r.pick([
      "unemployment rate",
      "share of students who own a laptop",
      "interest rate",
      "literacy rate in a district",
    ]);
    if (r.next() < 0.5) {
      return numItem({
        q: `The ${what} changed from ${a}% to ${b}%. By how many percentage points did it change?`,
        ans: b - a,
        format: (x) => `${x > 0 ? "+" : ""}${fixed(x, 1)} points`,
        wrong: [((b - a) / a) * 100, a - b, ((b - a) / b) * 100, b + a],
        why: `A change in percentage points is a simple difference: ${b} − ${a} = ${num(b - a)} points.`,
      });
    }
    const change = ((b - a) / a) * 100;
    return numItem({
      q: `The ${what} changed from ${a}% to ${b}%. What was the percentage change? Give the answer to one decimal place.`,
      ans: change,
      format: change1,
      wrong: [b - a, ((b - a) / b) * 100, (b / a) * 100, -change],
      why: `Percentage change = (${b} − ${a}) ÷ ${a} × 100 = ${change1(change)}. The difference of ${num(b - a)} is measured in percentage points, not percent.`,
    });
  }),
  gen("index-number", (r) => {
    const base = r.int(2, 60) * 20;
    const index = r.pick([80, 90, 105, 110, 120, 125, 140, 150, 160, 200]);
    const now = (base * index) / 100;
    const item = r.pick([
      "a kilogram of coffee",
      "a litre of cooking oil",
      "a bag of cement",
      "a kilogram of sugar",
    ]);
    return numItem({
      q: `The price of ${item} was ${n(base)} birr in the base year and is ${n(now)} birr now. What is the price index for now (base year = 100)?`,
      ans: index,
      wrong: [(base / now) * 100, now - base, index - 100, now],
      why: `Index = current price ÷ base-year price × 100 = ${n(now)} ÷ ${n(base)} × 100 = ${n(index)}.`,
    });
  }),
  gen("table-mean", (r) => {
    const { table, values, total, text } = makeTable(r);
    const mean = total / values.length;
    const sorted = [...values].sort((x, y) => x - y);
    return numItem({
      q: `${text} What is the mean of these five values?`,
      ans: mean,
      format: (x) => `${fixed(x, 1)} ${table.unit}`,
      wrong: [(sorted[0] + sorted[4]) / 2, sorted[2], total / 4, mean + table.step],
      why: `Mean = ${n(total)} ÷ 5 = ${fixed(mean, 1)} ${table.unit}.`,
    });
  }),
  gen("table-ratio", (r) => {
    const { table, values, text } = makeTable(r);
    const [i, j] = r.sample([0, 1, 2, 3, 4], 2);
    const a = values[i];
    const b = values[j];
    if (a === b) return null;
    return textItem(
      `${text} What is the ratio of the value for ${table.labels[i]} to the value for ${table.labels[j]}, in its simplest form?`,
      ratioText(a, b),
      [
        ratioText(b, a),
        ratioText(a + table.step, b),
        ratioText(a, b + table.step),
        ratioText(a, a + b),
      ],
      `${n(a)} : ${n(b)}. Divide both by their highest common factor, ${gcd(a, b)}, to get ${ratioText(a, b)}.`,
    );
  }),
  gen("table-difference", (r) => {
    const { table, values, text } = makeTable(r);
    const [i, j] = r.sample([0, 1, 2, 3, 4], 2);
    if (values[i] === values[j]) return null;
    const hi = values[i] > values[j] ? i : j;
    const lo = hi === i ? j : i;
    const diff = values[hi] - values[lo];
    return numItem({
      q: `${text} How many more ${table.unit} were recorded for ${table.labels[hi]} than for ${table.labels[lo]}?`,
      ans: diff,
      unit: table.unit,
      wrong: [values[hi] + values[lo], values[hi], values[lo], diff + table.step],
      why: `${n(values[hi])} − ${n(values[lo])} = ${n(diff)} ${table.unit}.`,
    });
  }),
  gen("two-way-table", (r) => {
    const maleYes = r.int(10, 60);
    const maleNo = r.int(10, 60);
    const femaleYes = r.int(10, 60);
    const femaleNo = r.int(10, 60);
    const total = maleYes + maleNo + femaleYes + femaleNo;
    const females = femaleYes + femaleNo;
    const yes = maleYes + femaleYes;
    const text = `A survey asked students whether they use a smartphone for studying. Male: ${maleYes} yes, ${maleNo} no. Female: ${femaleYes} yes, ${femaleNo} no.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${text} What percentage of the female students said yes? Give the answer to one decimal place.`,
        ans: (femaleYes / females) * 100,
        format: pct1,
        wrong: [
          (femaleYes / total) * 100,
          (femaleYes / yes) * 100,
          (femaleNo / females) * 100,
          (yes / total) * 100,
        ],
        why: `Only the ${females} female students count: ${femaleYes} ÷ ${females} × 100 = ${pct1((femaleYes / females) * 100)}.`,
      });
    }
    return numItem({
      q: `${text} What percentage of all the students surveyed said yes? Give the answer to one decimal place.`,
      ans: (yes / total) * 100,
      format: pct1,
      wrong: [
        (maleYes / (maleYes + maleNo)) * 100,
        (femaleYes / females) * 100,
        (yes / (maleNo + femaleNo)) * 100,
        (maleYes / total) * 100,
      ],
      why: `${maleYes} + ${femaleYes} = ${yes} of the ${total} students said yes: ${yes} ÷ ${total} × 100 = ${pct1((yes / total) * 100)}.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: algebraFacts, gens: algebraGens, genShare: 0.8 },
  "ch-2": { facts: equationsFacts, gens: equationsGens, genShare: 0.8 },
  "ch-3": { facts: socialFunctionsFacts, gens: socialFunctionsGens, genShare: 0.8 },
  "ch-4": { facts: descriptiveFacts, gens: STATS_GENS, genShare: 0.75 },
  "ch-5": { facts: probabilityFacts, gens: PROBABILITY_GENS, genShare: 0.75 },
  "ch-6": { facts: interpretationFacts, gens: interpretationGens, genShare: 0.8 },
};

export default spec;
