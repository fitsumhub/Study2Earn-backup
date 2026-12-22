/** Number formatting for generated questions: readable, consistent, and never "0.30000000000000004". */

const SUPERSCRIPT: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "-": "⁻",
};

const MINUS = "−";

// Reused formatters: Number#toLocaleString builds a new formatter on every call, which made
// generating a chapter's 1,000 questions several times slower.
const INTEGER_FORMAT = new Intl.NumberFormat("en-US");
const DECIMAL_FORMAT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 });
const FIXED_FORMATS = new Map<number, Intl.NumberFormat>();

function fixedFormat(decimals: number): Intl.NumberFormat {
  let format = FIXED_FORMATS.get(decimals);
  if (!format) {
    format = new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals });
    FIXED_FORMATS.set(decimals, format);
  }
  return format;
}

/** Superscript digits, e.g. sup(-11) → "⁻¹¹". */
export function sup(value: number | string): string {
  return String(value)
    .split("")
    .map((ch) => SUPERSCRIPT[ch] ?? ch)
    .join("");
}

function withMinus(text: string): string {
  return text.startsWith("-") ? MINUS + text.slice(1) : text;
}

/** Round to `sig` significant figures and return a plain number. */
export function toSig(x: number, sig = 3): number {
  if (x === 0 || !Number.isFinite(x)) return x;
  return Number(x.toPrecision(sig));
}

/** Scientific notation such as "6.67 × 10⁻¹¹". */
export function sci(x: number, sig = 3): string {
  if (x === 0) return "0";
  let exponent = Math.floor(Math.log10(Math.abs(x)));
  let mantissa = toSig(x / 10 ** exponent, sig);
  if (Math.abs(mantissa) >= 10) {
    mantissa = toSig(mantissa / 10, sig);
    exponent += 1;
  }
  const mantissaText = withMinus(String(mantissa));
  if (exponent === 0) return mantissaText;
  return `${mantissaText} × 10${sup(exponent)}`;
}

/**
 * Human-friendly number: whole numbers stay exact ("1,250"), other values are rounded to
 * `sig` significant figures ("12.5", "0.0035"), very large or small values use scientific
 * notation.
 */
export function num(x: number, sig = 3): string {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return "0";
  const abs = Math.abs(x);
  if (Number.isInteger(x) && abs < 1e9) return withMinus(INTEGER_FORMAT.format(x));
  if (abs >= 1e6 || abs < 1e-3) return sci(x, sig);
  const rounded = toSig(x, sig);
  return withMinus(DECIMAL_FORMAT.format(rounded));
}

/**
 * A given value written in full, never rounded to significant figures: 187.5 → "187.5",
 * 102.5 → "102.5", 14,784.000000000002 → "14,784". Use it for numbers a student calculates
 * with, so the question shows exactly the value the answer was worked out from.
 */
export function exact(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  const clean = Number(x.toPrecision(12));
  if (clean === 0) return "0";
  if (Number.isInteger(clean) && Math.abs(clean) < 1e9) {
    return withMinus(INTEGER_FORMAT.format(clean));
  }
  if (Math.abs(clean) >= 1e9 || Math.abs(clean) < 1e-3) return sci(clean, 12);
  return withMinus(DECIMAL_FORMAT.format(clean));
}

/** Fixed number of decimals, trailing zeros removed: fixed(2.50, 2) → "2.5". */
export function fixed(x: number, decimals: number): string {
  const rounded = Number(x.toFixed(decimals));
  return withMinus(fixedFormat(decimals).format(rounded));
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

/** Reduced fraction text: frac(6, 16) → "3/8", frac(4, 2) → "2". */
export function frac(numerator: number, denominator: number): string {
  if (denominator === 0) return "undefined";
  const sign = numerator * denominator < 0 ? MINUS : "";
  const g = gcd(numerator, denominator);
  const n = Math.abs(numerator) / g;
  const d = Math.abs(denominator) / g;
  return d === 1 ? `${sign}${n}` : `${sign}${n}/${d}`;
}

/** "+ 3" / "− 3" for writing expressions such as "2x − 3". */
export function signed(x: number, text = num(Math.abs(x))): string {
  return x < 0 ? `${MINUS} ${text}` : `+ ${text}`;
}

/** A polynomial term with its coefficient, e.g. term(3, "x²") → "3x²", term(1, "x") → "x". */
export function coef(c: number, variable: string): string {
  if (variable === "") return num(c);
  if (c === 1) return variable;
  if (c === -1) return `${MINUS}${variable}`;
  return `${num(c)}${variable}`;
}

/** Polynomial from [coefficient, power] pairs, highest power first: poly([[3,2],[-4,1],[5,0]]) → "3x² − 4x + 5". */
export function poly(terms: ReadonlyArray<readonly [number, number]>, variable = "x"): string {
  const parts: string[] = [];
  for (const [c, p] of terms) {
    if (c === 0) continue;
    const v = p === 0 ? "" : p === 1 ? variable : `${variable}${sup(p)}`;
    const body = p === 0 ? num(Math.abs(c)) : coef(Math.abs(c), v);
    if (parts.length === 0) parts.push(c < 0 ? `${MINUS}${body}` : body);
    else parts.push(`${c < 0 ? MINUS : "+"} ${body}`);
  }
  return parts.length ? parts.join(" ") : "0";
}

/**
 * Capitalise the first letter of a sentence, but only when it starts with an ordinary word:
 * "f(x) = …", "y = sin x", "a₁ = 2", "eˣ" and "pH" stay exactly as written.
 */
export function cap(text: string): string {
  const [first, second = "", third = ""] = text;
  if (!first || !/[a-z]/.test(first)) return text;
  const word =
    /[a-z]/.test(second) ||
    (second === " " && /[ai]/.test(first)) ||
    (second === "-" && /[a-z]/i.test(third));
  return word ? first.toUpperCase() + text.slice(1) : text;
}

/**
 * "a" or "an" for the word or number that follows, by how it is read aloud: an 8, an 80%,
 * an 11-year-old, an 18,000-birr loan, but a 1,800-birr loan; an hour, a unit, a one-off,
 * a European, an unusual case. Returns null for capitals read letter by letter or as a word
 * (an SME, a SACCO), which cannot be told apart.
 */
export function articleFor(next: string): "a" | "an" | null {
  const word = next.replace(/^[“"‘'(]+/, "");
  const digits = /^\d[\d,]*(?:\.\d+)?/.exec(word);
  if (digits) {
    const whole = Math.floor(Number(digits[0].replace(/,/g, "")));
    const lead = INTEGER_FORMAT.format(whole).split(",")[0];
    return lead.startsWith("8") || lead === "11" || lead === "18" ? "an" : "a";
  }
  if (/^[A-Z](?:[A-Z&]|-|$)/.test(word)) return null;
  const letters = /^[A-Za-z]+/.exec(word)?.[0] ?? "";
  if (!letters) return null;
  // Read letter by letter: genotypes (an RrYy plant, a Tt plant) and words such as mRNA or pH.
  if (/^[a-z][A-Z]/.test(letters) || isGenotype(letters)) {
    return "aefhilmnorsx".includes(letters[0].toLowerCase()) ? "an" : "a";
  }
  const w = word.toLowerCase();
  if (/^h(?:our|onest|ono(?:u)?r|eir)/.test(w)) return "an";
  if (/^(?:one\b|one-|once|eu|ewe)/.test(w)) return "a";
  if (/^u(?:ni(?![nmd])|se|sa|su|ti|to|bi|ra(?!b)|re|ri|ro|ku|ga|kr|vu)/.test(w)) return "a";
  return /^[aeiou]/.test(w) ? "an" : "a";
}

/** Pairs of one letter each, such as Rr, TT, rryy: a genotype. */
function isGenotype(text: string): boolean {
  if (text.length < 2 || text.length % 2 !== 0) return false;
  for (let i = 0; i < text.length; i += 2) {
    if (text[i].toLowerCase() !== text[i + 1].toLowerCase()) return false;
  }
  return true;
}

/**
 * Make "a"/"an" agree with a number that follows it ("a 80%" → "an 80%"). Templates put
 * numbers after a fixed article, so every generated text goes through this. A capital "A" is
 * changed only where it starts a sentence, so labels such as "Country A 80" stay as written.
 */
export function agreeArticles(text: string): string {
  return text.replace(
    /(^|[^\p{L}\p{N}_'’])(an?|An?) (\d[\d,]*(?:\.\d+)?)/gu,
    (whole: string, pre: string, art: string, digits: string, offset: number, all: string) => {
      if (art[0] === "A" && !/(?:^|[.?!:]\s+|[“"(‘\n])$/.test(all.slice(0, offset + pre.length))) {
        return whole;
      }
      const want = articleFor(digits) ?? "a";
      return `${pre}${art[0] === "A" ? cap(want) : want} ${digits}`;
    },
  );
}

/** "a, b and c" */
export function listJoin(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
