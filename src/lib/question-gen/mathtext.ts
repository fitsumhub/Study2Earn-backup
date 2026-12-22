/** Small helpers for writing maths in question text. */

import { frac, gcd, num } from "./format";
import type { Rng } from "./rng";

export const MINUS = "−";

const SUBSCRIPT: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
};

/** Subscript digits: sub(10) → "₁₀". */
export function sub(value: number | string): string {
  return String(value)
    .split("")
    .map((ch) => SUBSCRIPT[ch] ?? ch)
    .join("");
}

/** A number ready to be substituted into an expression: negatives in brackets, "(−3)". */
export function paren(x: number): string {
  return x < 0 ? `(${num(x)})` : num(x);
}

/** Random non-zero integer in [lo, hi]. */
export function nonZero(r: Rng, lo: number, hi: number): number {
  if (lo > 0 || hi < 0) return r.int(lo, hi);
  const x = r.int(lo, hi - 1);
  return x >= 0 ? x + 1 : x;
}

/** A multiple of π as text: pi(5, 6) → "5π/6", pi(-1, 2) → "−π/2", pi(2) → "2π". */
export function pi(numerator: number, denominator = 1): string {
  if (numerator === 0) return "0";
  const f = frac(numerator, denominator);
  const negative = f.startsWith(MINUS);
  const [top, bottom] = (negative ? f.slice(1) : f).split("/");
  const head = top === "1" ? "π" : `${top}π`;
  return `${negative ? MINUS : ""}${bottom ? `${head}/${bottom}` : head}`;
}

/**
 * coefficient × √radicand ÷ denominator, simplified: surd(6, 2, 4) → "3√2/2",
 * surd(1, 3) → "√3", surd(5, 1) → "5".
 */
export function surd(coefficient: number, radicand: number, denominator = 1): string {
  let c = coefficient;
  let k = radicand;
  for (let f = 2; f * f <= k; f++) {
    while (k % (f * f) === 0) {
      k /= f * f;
      c *= f;
    }
  }
  if (k === 1) return frac(c, denominator);
  const g = gcd(c, denominator);
  let top = c / g;
  let bottom = denominator / g;
  if (bottom < 0) {
    top = -top;
    bottom = -bottom;
  }
  const sign = top < 0 ? MINUS : "";
  const magnitude = Math.abs(top);
  const head = `${sign}${magnitude === 1 ? "" : magnitude}√${k}`;
  return bottom === 1 ? head : `${head}/${bottom}`;
}

/** 1 → "1st", 2 → "2nd", 11 → "11th", 23 → "23rd". */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** "x − 3" / "x + 3" / "x" for x − a. */
export function minusConst(a: number, variable = "x"): string {
  if (a === 0) return variable;
  return a > 0 ? `${variable} ${MINUS} ${num(a)}` : `${variable} + ${num(-a)}`;
}

export function factorial(n: number): number {
  let out = 1;
  for (let i = 2; i <= n; i++) out *= i;
  return out;
}

/** Number of ways to choose k from n (order ignored). */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let out = 1;
  for (let i = 1; i <= k; i++) out = (out * (n - k + i)) / i;
  return Math.round(out);
}

/** Number of ordered arrangements of k from n. */
export function arrange(n: number, k: number): number {
  let out = 1;
  for (let i = 0; i < k; i++) out *= n - i;
  return out;
}

/** Comma list of numbers: "4, 7, −2". */
export function numList(values: readonly number[]): string {
  return values.map((v) => num(v)).join(", ");
}
