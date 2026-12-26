/**
 * Independent checks of generated questions, written separately from the generators.
 *
 * Two levels, never presented as more than they are:
 * - "recomputed": a solver in this file read the numbers from the question text and recomputed
 *   the answer with its own formula (only for the generators listed in SOLVERS).
 * - "arithmetic": every calculation written in the explanation ("a × b = c") was re-evaluated and
 *   holds, and its result is the marked answer (and no other option). This proves the working
 *   is consistent, not that the right formula was chosen.
 * Anything else is "unverified" and needs a teacher's review; problems found are "failed".
 */

import type { MCQuestion } from "@/lib/exam-data";

// ── Numbers and arithmetic ─────────────────────────────────────────────────────────────

// The minus sign. (An en dash "–" is a range, as in "aged 15–64", never a minus.)
const MINUS = /−/g;
const SUPERSCRIPT: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
};

const SUP_DIGITS = /[⁰¹²³⁴⁵⁶⁷⁸⁹]/g;
const toAsciiExponent = (s: string) =>
  s.replace("⁻", "-").replace(SUP_DIGITS, (c) => SUPERSCRIPT[c] ?? c);

/** A number as displayed: plain ("1,234.5", "−3") or scientific ("2.5 × 10⁻⁴"). */
const NUMBER_SRC = String.raw`[−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*[×x]\s*10[⁻-]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)?`;

/** Parse a displayed number: "1,234.5", "−3", "45%", "2.5 × 10⁴" (returns null if none). */
export function parseNumber(text: string): number | null {
  const t = text.replace(MINUS, "-").trim();
  const sci = /^(-?\d+(?:\.\d+)?)\s*[×x]\s*10([⁻-]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(t);
  if (sci) return Number(sci[1]) * 10 ** Number(toAsciiExponent(sci[2]));
  const m = /^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/.exec(t);
  if (!m) return null;
  return Number(m[0].replace(/,/g, ""));
}

/**
 * Decimal places a displayed number is precise to ("37,565.74" → 2, "2.61 × 10⁻⁴" → 6,
 * "4.4 × 10³" → −2). Used for rounding tolerance.
 */
export function decimalsShown(text: string): number {
  const t = text.replace(MINUS, "-");
  const sci = /(\d+)(?:\.(\d+))?\s*[×x]\s*10([⁻-]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(t);
  if (sci) return (sci[2]?.length ?? 0) - Number(toAsciiExponent(sci[3]));
  const m = /^[^.]*?\d\.(\d+)/.exec(t);
  return m ? m[1].length : 0;
}

/**
 * Rounding places of a written result. A whole number of 4+ digits that ends in zeros may be a
 * value rounded to 3 significant figures ("12,700" for 12,740 → −2; "8,700" for 8,698 → −1).
 * Numbers of up to 3 digits ("900") are taken as exact.
 */
export function roundingPlaces(shown: string): number {
  const d = decimalsShown(shown);
  if (d !== 0 || /[×x]\s*10/.test(shown)) return d;
  const digits = shown.replace(/[^\d]/g, "");
  const zeros = digits.length - digits.replace(/0+$/, "").length;
  return digits.length > 3 && zeros > 0 ? -Math.min(zeros, digits.length - 3) : 0;
}

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };

/** `fixed` numbers (exponents) are never swapped by evalArithmetic's `replace`. */
type Token = { kind: "num"; value: number; fixed?: boolean } | { kind: "op"; value: string };

/**
 * Tokenize a pure arithmetic expression; null when it contains anything else. A number in
 * scientific notation ("3.4 × 10⁶") and a tight fraction ("3/5", no spaces) are single numbers,
 * so "12 ÷ 3/5" is 12 ÷ (3/5) and "x ÷ 3.4 × 10⁶" divides by 3.4 million.
 */
function tokenize(expr: string): Token[] | null {
  const s = expr.replace(MINUS, "-");
  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) {
      i += 1;
      continue;
    }
    const rest = s.slice(i);
    const sci = /^(\d+(?:\.\d+)?)\s*[×x]\s*10([⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(rest);
    if (sci) {
      tokens.push({ kind: "num", value: Number(sci[1]) * 10 ** Number(toAsciiExponent(sci[2])) });
      i += sci[0].length;
      continue;
    }
    // (Not after "√": "√2/2" is √2 ÷ 2.)
    const afterRoot = tokens.length > 0 && tokens[tokens.length - 1].value === "√";
    const frac = afterRoot ? null : /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)(?!\d|\.\d)/.exec(rest);
    if (frac) {
      if (Number(frac[2]) === 0) return null;
      tokens.push({ kind: "num", value: Number(frac[1]) / Number(frac[2]) });
      i += frac[0].length;
      continue;
    }
    const num = /^(?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.\d+)?/.exec(rest);
    if (num) {
      tokens.push({ kind: "num", value: Number(num[0].replace(/,/g, "")) });
      i += num[0].length;
      continue;
    }
    const c = s[i];
    if (c in FRACTIONS) {
      tokens.push({ kind: "num", value: FRACTIONS[c] });
      i += 1;
      continue;
    }
    if (c === "⁻" || c in SUPERSCRIPT) {
      let digits = "";
      if (c === "⁻") {
        digits = "-";
        i += 1;
      }
      while (i < s.length && s[i] in SUPERSCRIPT) digits += SUPERSCRIPT[s[i++]];
      if (digits === "" || digits === "-") return null;
      tokens.push({ kind: "op", value: "^" }, { kind: "num", value: Number(digits), fixed: true });
      continue;
    }
    if ("+-×x*÷/^()√%".includes(c)) {
      tokens.push({ kind: "op", value: c === "x" ? "×" : c === "*" ? "×" : c === "/" ? "÷" : c });
      i += 1;
      continue;
    }
    return null;
  }
  return tokens;
}

/** Evaluate tokens with the usual precedence: (), √, ^, unary −, × ÷, + −; "%" means ÷100. */
function evaluate(tokens: Token[]): number | null {
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (v: string) => peek()?.kind === "op" && peek().value === v;
  const primary = (): number | null => {
    const t = peek();
    if (!t) return null;
    if (t.kind === "num") {
      pos += 1;
      return t.value;
    }
    if (t.value === "(") {
      pos += 1;
      const v = sum();
      if (v === null || !isOp(")")) return null;
      pos += 1;
      return v;
    }
    if (t.value === "√") {
      pos += 1;
      const v = power();
      return v === null || v < 0 ? null : Math.sqrt(v);
    }
    if (t.value === "-") {
      pos += 1;
      const v = power();
      return v === null ? null : -v;
    }
    return null;
  };
  const postfix = (): number | null => {
    let v = primary();
    while (v !== null && isOp("%")) {
      pos += 1;
      v /= 100;
    }
    return v;
  };
  const power = (): number | null => {
    const base = postfix();
    if (base === null) return null;
    if (isOp("^")) {
      pos += 1;
      const exp = power();
      return exp === null ? null : base ** exp;
    }
    return base;
  };
  const product = (): number | null => {
    let v = power();
    while (v !== null && (isOp("×") || isOp("÷"))) {
      const op = peek().value;
      pos += 1;
      const r = power();
      if (r === null) return null;
      if (op === "÷" && r === 0) return null;
      v = op === "×" ? v * r : v / r;
    }
    return v;
  };
  const sum = (): number | null => {
    let v = product();
    while (v !== null && (isOp("+") || isOp("-"))) {
      const op = peek().value;
      pos += 1;
      const r = product();
      if (r === null) return null;
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  const v = sum();
  return v !== null && pos === tokens.length && Number.isFinite(v) ? v : null;
}

/**
 * Value of an arithmetic expression such as "(30 − 20) ÷ 20 × 100", or null. `replace` swaps
 * numbers for other values (a rounded intermediate result for its unrounded value).
 */
export function evalArithmetic(expr: string, replace?: Map<number, number>): number | null {
  const tokens = tokenize(expr);
  if (!tokens || tokens.length === 0) return null;
  if (replace) {
    for (const t of tokens) {
      if (t.kind === "num" && !t.fixed && replace.has(t.value)) {
        t.value = replace.get(t.value) as number;
      }
    }
  }
  return evaluate(tokens);
}

/**
 * True when `actual`, rounded to `places` decimal places (negative: tens, hundreds…), can be
 * displayed as `shown`.
 */
export function roundsTo(actual: number, shown: number, places: number): boolean {
  return Math.abs(actual - shown) <= 0.5 * 10 ** -places + 1e-9 * Math.max(1, Math.abs(shown));
}

/** One checked step of working: `expr` (worked out) compared with what the text says it equals. */
export type Equation = {
  expr: string;
  value: number;
  shown: string;
  result: number;
  places: number;
  /** The result was written as a percentage ("= 81.1%"). */
  percent: boolean;
  /** The expression's value rounds to the written result (a fraction may be shown as a %). */
  holds: boolean;
  /** It only holds when an earlier rounded result is replaced by its unrounded value. */
  viaUnrounded: boolean;
};

// A term of working: starts with a digit, "(", "√", "½" or a minus sign and continues with
// digits, operators, spaces, decimal points and superscripts. No letters.
const TERM = String.raw`(?:√|-)?[\d(½¼¾][\d\s.,()+\-×*÷/^√%½¼¾⁰¹²³⁴⁵⁶⁷⁸⁹⁻]*`;
const WHOLE_TERM = new RegExp(String.raw`^\s*(${TERM})\s*$`);
const LEAD_TERM = new RegExp(String.raw`^\s*(${TERM})`);
const PLAIN_NUMBER = new RegExp(String.raw`^(${NUMBER_SRC})(\s*%)?$`);
const HAS_OPERATOR = /[+\-×÷/^√%⁰¹²³⁴⁵⁶⁷⁸⁹*½¼¾]/;
// Sentences about other number bases ("1 + 1 = 10 in binary") are not decimal arithmetic.
const OTHER_BASE = /\b(?:binary|hexadecimal|hex|octal|base[- ]?\d+)\b/i;
// A term glued to a letter or symbol ("F(−2)", "2x", "5F", "f′(1)") is not plain arithmetic.
const GLUED = /[A-Za-z0-9′₀-₉_)]/;

/** The term at the start of a segment, if it is not glued to the text after it. */
function leadTerm(segment: string): string | null {
  const m = LEAD_TERM.exec(segment);
  if (!m) return null;
  const term = m[1].trim().replace(/[,\s]+$/, "");
  const after = segment.slice(segment.indexOf(term) + term.length);
  if (after.length > 0 && GLUED.test(after[0])) return null;
  return term;
}

/**
 * The term at the end of a segment, if it stands on its own: not glued to the text before it,
 * and not the last operand of a formula in words ("votes cast ÷ registered voters × 100").
 */
function trailTerm(segment: string): string | null {
  const s = segment.replace(/\s+$/, "");
  for (let p = 0; p < s.length; p++) {
    if (p > 0 && !/[\s:,=]/.test(s[p - 1])) continue;
    const m = WHOLE_TERM.exec(s.slice(p));
    if (!m) continue;
    const before = s.slice(0, p);
    const term = m[1].trim();
    // An operand of a formula in words, or the argument of a function ("log₄ 1/4").
    if (/[×÷+\-*/^–]\s*$/.test(before)) return null;
    if (/(?:\b(?:log|ln|sin|cos|tan|lim|exp|sqrt)|[₀-₉])\s*$/i.test(before)) return null;
    // A bare number after words ("from 0 to 3 = …") is part of the sentence, not a step.
    if (PLAIN_NUMBER.test(term) && /[A-Za-z]\s*$/.test(before)) return null;
    return term;
  }
  return null;
}

type Term = {
  text: string;
  value: number;
  /** With "%" read as a unit rather than ÷100 ("12% − 5 = 7%" in percentage points). */
  pointsValue?: number;
  plain: boolean;
  percent: boolean;
  places: number;
  /** "≈" links this term to the one before it. */
  approx: boolean;
};

function toTerm(text: string, approx: boolean, replace?: Map<number, number>): Term | null {
  const plain = PLAIN_NUMBER.exec(text);
  if (plain) {
    const value = parseNumber(plain[1]);
    if (value === null) return null;
    return {
      text,
      value,
      plain: true,
      percent: Boolean(plain[2]),
      places: roundingPlaces(plain[1]),
      approx,
    };
  }
  if (!HAS_OPERATOR.test(text.replace(/^-/, ""))) return null;
  const value = evalArithmetic(text, replace);
  if (value === null) return null;
  const points = text.includes("%") ? evalArithmetic(text.replace(/%/g, ""), replace) : null;
  return {
    text,
    value,
    pointsValue: points ?? undefined,
    plain: false,
    percent: false,
    places: 12,
    approx,
  };
}

/**
 * Arithmetic statements in a text: chains of terms joined by "=" or "≈" ("a × b = c ÷ d ≈ e").
 * Each sentence is read separately. The first worked-out term of a chain is taken as exact; a
 * written number must round to it, and a restated expression must agree with it to 0.1%.
 * Terms mixing in words or units are skipped, not guessed.
 */
export function findEquations(text: string): Equation[] {
  const out: Equation[] = [];
  // Earlier written results → their unrounded values (for steps that reuse a rounded result).
  const unrounded = new Map<number, number>();
  const prepared = text
    .replace(MINUS, "-")
    // "… = 80% of 2,500 = 2,000": the 80% ends one step and starts the next.
    .replace(/([=≈]\s*)(-?[\d.,]+)%\s+of\s+/g, "$1$2%; $2% × ")
    .replace(/%\s+of\s+/g, "% × ")
    .replace(/(\d)\s+x\s+(\d)/g, "$1 × $2");
  for (const sentence of prepared.split(/\.(?=\s|$)|[;!?\n]|:\s/)) {
    if (OTHER_BASE.test(sentence)) continue;
    const parts = sentence.split(/([=≈])/);
    // parts: segment, sign, segment, sign, …
    const chains: { texts: string[]; approx: boolean[]; tail: string }[] = [];
    let current: { texts: string[]; approx: boolean[]; tail: string } | null = null;
    for (let i = 0; i < parts.length; i += 2) {
      const segment = parts[i];
      const sign = i > 0 ? parts[i - 1] : "=";
      const whole = WHOLE_TERM.exec(segment);
      if (current) {
        const lead = whole ? whole[1].trim() : leadTerm(segment);
        if (lead) {
          current.texts.push(lead);
          current.approx.push(sign === "≈");
          if (!whole) current.tail = segment.slice(segment.indexOf(lead) + lead.length);
        }
        if (!whole || !lead) {
          chains.push(current);
          current = null;
        }
      }
      if (!current && i + 1 < parts.length) {
        const start = whole ? whole[1].trim() : trailTerm(segment);
        if (start) current = { texts: [start], approx: [false], tail: "" };
      }
    }
    if (current) chains.push(current);

    for (const chain of chains) {
      if (chain.texts.length < 2) continue;
      // Whole-number division with a remainder: "95 ÷ 16 = 5 remainder 15".
      const div = /^(\d+)\s*÷\s*(\d+)$/.exec(chain.texts[0]);
      const rem = /^\s*(?:remainder|rem\.?|r)\s*(\d+)/i.exec(chain.tail);
      if (div && rem && chain.texts.length === 2) {
        const [a, b] = [Number(div[1]), Number(div[2])];
        const q = parseNumber(chain.texts[1]) ?? NaN;
        const holds = Math.floor(a / b) === q && a % b === Number(rem[1]);
        out.push({
          expr: chain.texts[0],
          value: Math.floor(a / b),
          shown: `${chain.texts[1]} remainder ${rem[1]}`,
          result: q,
          places: 0,
          percent: false,
          holds,
          viaUnrounded: false,
        });
        continue;
      }
      const terms = chain.texts.map((t, k) => toTerm(t, chain.approx[k]));
      const anchorAt = terms.findIndex((t) => t !== null && !t.plain);
      if (anchorAt < 0) continue;
      const anchor = terms[anchorAt] as Term;
      // A step may reuse an earlier rounded result; then compare with the unrounded working too.
      const anchorAgain =
        unrounded.size > 0 ? (toTerm(anchor.text, false, unrounded)?.value ?? null) : null;
      let chainExact = anchor.value;
      terms.forEach((t, k) => {
        if (!t || k === anchorAt) return;
        // A written number must round to the working; a restated expression (often with rounded
        // numbers in it) must agree to 0.5%.
        const fits = (v: number) =>
          t.plain
            ? roundsTo(v, t.value, t.places) ||
              (t.percent && roundsTo(v * 100, t.value, t.places)) ||
              (t.approx && Math.abs(v - t.value) <= 1e-3 * Math.abs(v))
            : Math.abs(v - t.value) <= 5e-3 * Math.max(Math.abs(v), 1e-12);
        // Percentages: "83% − 40% = 43 percentage points" (% as a unit), and a share worked out
        // from percentages written in percent ("25% × 76% + 75% × 12% = 19 + 9 = 28%").
        const anchorHasPercent = anchor.text.includes("%");
        let holds =
          fits(anchor.value) ||
          (anchor.pointsValue !== undefined && fits(anchor.pointsValue)) ||
          (anchorHasPercent && Math.abs(anchor.value) <= 1 && fits(anchor.value * 100));
        let viaUnrounded = false;
        if (!holds && anchorAgain !== null && fits(anchorAgain)) {
          holds = true;
          viaUnrounded = true;
          chainExact = anchorAgain;
        }
        out.push({
          expr: anchor.text,
          value: anchor.value,
          shown: t.text,
          result: t.value,
          places: t.plain ? t.places : 12,
          percent: t.percent,
          holds,
          viaUnrounded,
        });
        if (holds && t.plain) {
          // Keep the unrounded value on the written scale (a fraction written as a % is × 100).
          const scaled =
            t.percent && !roundsTo(chainExact, t.value, t.places) ? chainExact * 100 : chainExact;
          unrounded.set(t.value, scaled);
        }
      });
    }
  }
  return out;
}

// ── Independent solvers (read the stem, recompute with their own formula) ──────────────

type Solver = (stem: string) => number | null;

const nums = (text: string): number[] =>
  [...text.replace(MINUS, "-").matchAll(/-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g)].map((m) =>
    Number(m[0].replace(/,/g, "")),
  );

/**
 * Solvers keyed by "course:generator". Each reads the stem's own numbers and wording; it returns
 * null when the stem does not have the expected shape (then the question is not counted as
 * recomputed). Formulas are written here independently of the generator code.
 */
export const SOLVERS: Record<string, Solver> = {};

// ── Verdicts ─────────────────────────────────────────────────────────────────────────

export type VerifyLevel = "recomputed" | "arithmetic" | "unverified" | "failed";

export type Verdict = {
  level: VerifyLevel;
  /** Problems that make the question wrong or ambiguous (level "failed"). */
  problems: string[];
  /** Things a teacher should look at; they do not fail the question. */
  review: string[];
  /** What was checked. */
  checked: string[];
};

type CheckableQuestion = MCQuestion & { source?: string; group?: string };

type Shown = { value: number; places: number };

/** Numeric value of an option when it is a number (with optional unit), else null. */
export function optionValue(option: string): Shown | null {
  const t = option.trim();
  if (!/^[−-]?\d/.test(t)) return null;
  // A fraction such as "−12/5" or "3/11" (exact).
  const frac = /^([−-])?(\d+)\/(\d+)$/.exec(t);
  if (frac) {
    if (Number(frac[3]) === 0) return null;
    return { value: (frac[1] ? -1 : 1) * (Number(frac[2]) / Number(frac[3])), places: 12 };
  }
  // "3 and 4", "1 RR : 1 Rr" or "2 hours 5 minutes" are not single numbers.
  if ((t.replace(MINUS, "-").match(new RegExp(NUMBER_SRC, "g")) ?? []).length !== 1) return null;
  if (t.includes(":")) return null;
  const m = new RegExp(`^${NUMBER_SRC}`).exec(t.replace(MINUS, "-"));
  if (!m) return null;
  const value = parseNumber(m[0]);
  if (value === null) return null;
  return { value, places: roundingPlaces(m[0]) };
}

/** Every number written in a text (scientific notation included). */
export function numbersIn(text: string): Shown[] {
  const out: Shown[] = [];
  const re = new RegExp(String.raw`(-?)(\d+)\/(\d+)(?!\d|\.\d)|${NUMBER_SRC}`, "g");
  for (const m of text.replace(MINUS, "-").matchAll(re)) {
    if (m[2] !== undefined) {
      if (Number(m[3]) !== 0) {
        out.push({ value: (m[1] ? -1 : 1) * (Number(m[2]) / Number(m[3])), places: 12 });
      }
      continue;
    }
    const value = parseNumber(m[0]);
    if (value !== null) out.push({ value, places: roundingPlaces(m[0]) });
  }
  return out;
}

const UNITS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const WORD_NUMBER = new RegExp(
  `\\b(?:(${TENS.slice(2).join("|")})(?:-(${UNITS.slice(1, 10).join("|")}))?|(${UNITS.join("|")}))\\b`,
  "gi",
);

/**
 * Whole numbers from zero to ninety-nine written as words ("Seventeen", "fifty-one"). Used only
 * to tell whether an explanation states the answer, never to check working.
 */
function wordNumbersIn(text: string): Shown[] {
  return [...text.matchAll(WORD_NUMBER)].map((m) => ({
    value: m[1]
      ? TENS.indexOf(m[1].toLowerCase()) * 10 + (m[2] ? UNITS.indexOf(m[2].toLowerCase()) : 0)
      : UNITS.indexOf(m[3].toLowerCase()),
    places: 0,
  }));
}

/** The text after an option's number: "272 seconds" → "seconds", "4.4 × 10⁻³ kg" → "kg". */
function unitOf(option: string): string {
  const t = option.trim().replace(MINUS, "-");
  // A bare fraction ("1/2") is a plain number, so it can be compared with "0.5".
  if (/^-?\d+\/\d+$/.test(t)) return "";
  return t.replace(new RegExp(`^${NUMBER_SRC}`), "").trim();
}

/**
 * Two written numbers that stand for the same value: equal when written to the same precision;
 * otherwise the more precise one must round to the other. An exact fraction ("1/3") never
 * matches a whole number ("0"): whole-number options in maths items are exact.
 */
function sameShown(a: Shown, b: Shown): boolean {
  const eq = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x));
  if (a.places === b.places) return eq(a.value, b.value);
  const [fine, coarse] = a.places > b.places ? [a, b] : [b, a];
  if (coarse.places === 0 && fine.places >= 12) return eq(fine.value, coarse.value);
  return roundsTo(fine.value, coarse.value, coarse.places);
}

/** Lower-case text without punctuation (decimal points between digits are kept). */
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/(?<!\d)\.|\.(?!\d)/g, "")
    .replace(/[“”"'’,;:!?()]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Check one question. `courseId` selects a solver for generated calculations (SOLVERS key is
 * `${courseId}:${group}`); without it only the arithmetic and consistency checks run.
 */
export function verifyQuestion(q: CheckableQuestion, courseId?: string): Verdict {
  const problems: string[] = [];
  const review: string[] = [];
  const checked: string[] = [];
  const answer = q.options[q.correctIndex] ?? "";
  const answerNum = optionValue(answer);
  const others = q.options.filter((_, i) => i !== q.correctIndex);

  // Shape: four different options and one marked answer.
  if (q.options.length !== 4) problems.push(`has ${q.options.length} options, not 4`);
  if (q.correctIndex < 0 || q.correctIndex >= q.options.length) problems.push("no marked answer");
  // Options must differ as written (punctuation counts: it is the point of APA and grammar items).
  if (new Set(q.options.map((o) => o.trim().replace(/\s+/g, " "))).size !== q.options.length) {
    problems.push("ambiguous: two options read the same");
  }

  // Ambiguity: another option, in the same unit, shows the same number as the answer.
  if (answerNum) {
    const unit = unitOf(answer);
    for (const o of others) {
      const v = optionValue(o);
      if (!v || unitOf(o) !== unit) continue;
      if (v.value === answerNum.value) {
        problems.push(`ambiguous: option "${o}" equals the answer "${answer}"`);
      } else if (
        // Adjacent whole numbers are deliberate off-by-one slips; for rounded decimals a very close
        // option could be reached by rounding at a different step, so a teacher should look.
        !Number.isInteger(answerNum.value) &&
        Math.abs(v.value - answerNum.value) <= 0.005 * Math.abs(answerNum.value)
      ) {
        review.push(`option "${o}" is within 0.5% of the answer "${answer}"`);
      }
    }
  }

  // Leakage: the answer's wording (2+ words) appears in the question and no other option's does.
  // (When the question lists all the choices, such as "Candidate A … Candidate D", that is fine.)
  // Whole words only: "1 : 2" is not leaked by "Week 1 220".
  const stem = ` ${norm(q.question)} `;
  const inStem = (text: string) => stem.includes(` ${norm(text)} `);
  if (
    !answerNum &&
    answer.trim().split(/\s+/).length >= 2 &&
    inStem(answer) &&
    !others.some(inStem)
  ) {
    review.push("the answer's wording appears in the question");
  }

  // Explanation quality: it must say more than the answer, or show working.
  const why = q.explanation.trim();
  if (why.length < 25 && !/[=÷×]/.test(why)) review.push("explanation is very short");
  if (norm(why) === norm(answer)) review.push("explanation only repeats the answer");

  // Level 1: arithmetic written in the explanation (not when the question is about another number
  // base: there "68 = 6 × 16 + 8" reads a hexadecimal 68).
  const equations = OTHER_BASE.test(q.question) ? [] : findEquations(why);
  const wrong = equations.filter((e) => !e.holds);
  for (const e of wrong) {
    problems.push(
      `working does not hold: ${e.expr} = ${e.shown} (actually ${+e.value.toFixed(6)})`,
    );
  }

  if (equations.some((e) => e.holds && e.viaUnrounded)) {
    review.push("a step reuses a rounded result (it holds with the unrounded value)");
  }

  let workingGivesAnswer = false;
  if (answerNum) {
    const asShown = (e: Equation): Shown => ({ value: e.result, places: e.places });
    const stated = numbersIn(why).some((n) => sameShown(n, answerNum));
    workingGivesAnswer = equations.some((e) => e.holds && sameShown(asShown(e), answerNum));
    if (!stated) {
      // The working never reaches the marked answer; if it reaches another option, it contradicts it.
      const hit = others.find((o) => {
        const v = optionValue(o);
        return v && equations.some((e) => sameShown(asShown(e), v));
      });
      if (hit) problems.push(`contradiction: the working gives option "${hit}", not "${answer}"`);
      else if (!wordNumbersIn(why).some((n) => sameShown(n, answerNum))) {
        review.push("the explanation never states the answer's value");
      }
    }
  }

  // Level 2: an independent solver for this generator.
  let recomputed = false;
  const solver = courseId && q.group ? SOLVERS[`${courseId}:${q.group}`] : undefined;
  if (solver && answerNum) {
    const value = solver(q.question);
    if (value !== null) {
      if (roundsTo(value, answerNum.value, answerNum.places)) recomputed = true;
      else problems.push(`solver got ${+value.toFixed(6)}, but the marked answer is "${answer}"`);
    }
  }

  if (problems.length > 0) return { level: "failed", problems, review, checked };
  if (recomputed) {
    checked.push("answer recomputed from the numbers in the question");
    return { level: "recomputed", problems, review, checked };
  }
  if (workingGivesAnswer && wrong.length === 0) {
    checked.push(`${equations.length} step(s) of working re-done; they reach the marked answer`);
    return { level: "arithmetic", problems, review, checked };
  }
  return { level: "unverified", problems, review, checked };
}

/**
 * True for a generated calculation whose working or answer this file re-checked without finding
 * a problem. Used for the "checked" label on exam papers; hand-written and fact questions are
 * never labelled.
 */
export function isIndependentlyChecked(q: MCQuestion): boolean {
  const c = q as CheckableQuestion;
  if (c.source !== "calc") return false;
  const level = verifyQuestion(c, courseOfGeneratedId(c.id)).level;
  return level === "recomputed" || level === "arithmetic";
}

/** The course id in a generated question's id ("economics-ch-3-g12" → "economics"). */
export function courseOfGeneratedId(id: string): string | undefined {
  const at = id.indexOf("-ch-");
  return at > 0 ? id.slice(0, at) : undefined;
}
