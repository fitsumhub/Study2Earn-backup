/**
 * Notes hold math as models wrote it: a citation inside the delimiters, a `$$` with no partner,
 * LaTeX that does not parse. Everything is cleaned here before KaTeX sees it, at display time, so
 * notes that are already saved are fixed too.
 */
import katex from "katex";

/** [Page 5], [Page 1, Page 2], [Page 7, 8], [Slide 3-4] */
const CITATION = /\[\s*(?:pages?|slides?)\s*\d[^\]\n]*\]/gi;
/** A `$` that is not written as `\$`. */
const DOLLARS = /(?<!\\)\$+/g;

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const CITATION_CLASS =
  "s2e-cite mx-0.5 inline-block whitespace-nowrap rounded-full border border-border bg-muted px-1.5 align-baseline font-sans text-[10px] font-semibold not-italic leading-4 text-muted-foreground";

/** "[Page 7, 8]" at the start of the text, as a short label. A link or other brackets are not one. */
export function readCitation(text: string) {
  const match = text.match(/^\[\s*((?:pages?|slides?)\s*\d[^\]\n]*)\](?!\()/i);
  if (!match) return null;
  const kinds = new Set(match[1].toLowerCase().match(/page|slide/g));
  const numbers = match[1]
    .replace(/pages?|slides?/gi, "")
    .replace(/\band\b|&|;/gi, ",")
    .replace(/\s*[-–—]\s*/g, "–")
    .replace(/\s*,[\s,]*/g, ", ")
    .trim();
  if (kinds.size !== 1 || !/^\d+(?:(?:, |–)\d+)*$/.test(numbers)) return null;
  const slide = kinds.has("slide");
  const many = /[,–]/.test(numbers);
  return {
    length: match[0].length,
    label: slide ? `slide ${numbers}` : `p.${numbers}`,
    title: `${slide ? "Slide" : "Page"}${many ? "s" : ""} ${numbers}`,
  };
}

function citationHtml(citation: string): string {
  const read = readCitation(citation);
  if (!read) return ` ${escapeHtml(citation)}`;
  return ` <span class="${CITATION_CLASS}" title="${read.title}">${read.label}</span>`;
}

const SYMBOLS: Record<string, string> = {
  times: "×",
  div: "÷",
  cdot: "·",
  pm: "±",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ne: "≠",
  neq: "≠",
  approx: "≈",
  to: "→",
  rightarrow: "→",
  Rightarrow: "⇒",
  infty: "∞",
  sum: "Σ",
  prod: "∏",
  int: "∫",
  sqrt: "√",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  Delta: "Δ",
  theta: "θ",
  lambda: "λ",
  mu: "μ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  phi: "φ",
  omega: "ω",
  Omega: "Ω",
  left: "",
  right: "",
  quad: " ",
  qquad: " ",
};

/** LaTeX as words and symbols, for when it cannot be typeset: never the source itself. */
export function readableMath(tex: string): string {
  let text = tex.replace(DOLLARS, "").replace(/\\(?:begin|end)\s*\{[^{}]*\}/g, " ");
  // Innermost first, so a fraction inside a fraction unfolds too.
  for (let previous = ""; previous !== text; ) {
    previous = text;
    text = text
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)")
      .replace(/\\(?:text|textbf|textit|mathrm|mathbf|mathit|operatorname)\s*\{([^{}]*)\}/g, "$1");
  }
  return text
    .replace(/\\\\/g, " ")
    .replace(/\\([a-zA-Z]+)/g, (_, name: string) => SYMBOLS[name] ?? name)
    .replace(/\\([%$&#_{}])/g, "$1")
    .replace(/[\\{}&]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function typeset(tex: string, displayMode: boolean): string | null {
  if (!tex) return "";
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: true,
      output: "htmlAndMathml",
      strict: false,
    });
  } catch {
    return null;
  }
}

/** HTML for one piece of math. Citations found inside it are written after it, as plain text. */
export function renderKatex(tex: string, displayMode = false): string {
  const citations = tex.match(CITATION) ?? [];
  const body = tex.replace(CITATION, "").trim();
  // As written first: `$` is legitimate inside \text{}. Only then without the stray ones.
  const html =
    typeset(body, displayMode) ??
    typeset(body.replace(DOLLARS, "").trim(), displayMode) ??
    `<span class="math-fallback">${escapeHtml(readableMath(body))}</span>`;
  return html + citations.map(citationHtml).join("");
}

export type MathBlock = { tex: string; after: string; next: number };

/** The `$$` block starting on this line, or null. `after` is prose that followed the closing `$$`. */
export function readMathBlock(lines: string[], start: number): MathBlock | null {
  const line = lines[start].trim();

  if (!line.startsWith("$$")) {
    // LaTeX whose opening `$$` was lost: "\text{…}$$ [Page 5]".
    const close = line.indexOf("$$");
    if (close < 0 || !/^\\[a-zA-Z]+/.test(line)) return null;
    return { tex: line.slice(0, close), after: line.slice(close + 2), next: start + 1 };
  }

  const first = line.slice(2);
  const close = first.indexOf("$$");
  if (close >= 0)
    return { tex: first.slice(0, close), after: first.slice(close + 2), next: start + 1 };

  const body = [first];
  for (let i = start + 1; i < lines.length; i++) {
    const next = lines[i].trim();
    // Display math has no blank lines, headings or code fences in it: the `$$` was never closed.
    if (!next || /^(#{1,4}\s|```)/.test(next)) break;
    const end = next.indexOf("$$");
    if (end >= 0) {
      body.push(next.slice(0, end));
      return { tex: body.join("\n").trim(), after: next.slice(end + 2), next: i + 1 };
    }
    body.push(next);
  }
  // Only the opening line is taken, so the notes below it stay notes.
  return { tex: first, after: "", next: start + 1 };
}

/** A LaTeX run with a `$$` on one side only, inside prose, becomes ordinary inline math. */
export function repairInlineMath(text: string): string {
  if (text.includes("`") || text.split("$$").length !== 2) return text;
  return text
    .replace(/\$?(\\[a-zA-Z]+[^$]*?)\s*\$\$/, (_, tex: string) => `$${tex}$`)
    .replace(/\$\$\s*(\\[a-zA-Z]+[^$[]*?)\s*(?=$|\[)/, (_, tex: string) => `$${tex}$ `);
}
