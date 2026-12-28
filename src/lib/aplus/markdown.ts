/**
 * Shared normalizer and validator for AI-generated Smart Notes Markdown.
 *
 * Pure browser + server module (no server-only imports). Repairs literal `\n` / `\r\n`
 * sequences produced when a model double-escapes newlines inside JSON strings (or when
 * JSON salvage reads a double-escaped string), while leaving real Markdown, C/C++ string
 * escapes such as `"Hello\n"`, code blocks, and LaTeX commands such as `\neq`, `\nabla`,
 * and `\nu` untouched.
 */

export const MAX_NOTE_HEADING_LENGTH = 200;

/**
 * Matches an unescaped literal `\n` (not preceded by another backslash) that introduces
 * common Markdown block syntax or another literal `\n`.
 */
const ESCAPED_MD_STRUCTURE_RE =
  /(?<!\\)\\n(?=[ \t]*(?:\\r?\\n|#{1,6}\s|[-*+]\s|\d+[.)]\s|\||>|```|\$\$|---))/;

/** Unwrap escaped line breaks inside a single-line fenced code block while protecting string literals. */
function unwrapEscapedCodeFence(fence: string): string {
  // Leave normal multi-line fenced code blocks untouched.
  if (fence.includes("\n")) return fence;
  if (!fence.includes("\\n") && !fence.includes("\\r")) return fence;

  const saved: string[] = [];
  const stash = (match: string) => {
    const token = `\u0000S2E_CODE_${saved.length}\u0000`;
    saved.push(match);
    return token;
  };

  // Protect quoted string/char literals inside code (e.g. `cout << "Hello\n";`).
  let body = fence.replace(/"(?:\\.|[^"\\])*"/g, (m) => stash(m));
  body = body.replace(/'(?:\\.|[^'\\])*'/g, (m) => stash(m));
  body = body.replace(/(?<!\\)\\r\\n/g, "\n").replace(/(?<!\\)\\n/g, "\n");

  for (let i = saved.length - 1; i >= 0; i--) {
    const val = saved[i];
    body = body.replace(`\u0000S2E_CODE_${i}\u0000`, () => val);
  }
  return body;
}

/**
 * Repair double-escaped newline sequences in AI-written Markdown without corrupting
 * code literals (`"Hello\n"`) or LaTeX commands (`\neq`, `\nabla`, `\nu`, …).
 */
export function normalizeAiMarkdown(raw: string): string {
  if (!raw || typeof raw !== "string") return "";

  let text = raw.replace(/\r\n?/g, "\n");
  // Fast path: nothing escaped at all.
  if (!text.includes("\\n") && !text.includes("\\r")) return text;

  const hasEscapedStructure = ESCAPED_MD_STRUCTURE_RE.test(text) || /^#{1,6}\s[^\n]*\\n/.test(text);
  if (!hasEscapedStructure) return text;

  // Protect spans where literal `\n` must never be turned into a line break.
  const saved: string[] = [];
  const stashWith = (kind: "KEEP" | "FENCE") => (match: string) => {
    const token = `\u0000S2E_${kind}_${saved.length}\u0000`;
    saved.push(match);
    return token;
  };
  const stash = stashWith("KEEP");
  const stashFence = stashWith("FENCE");

  // 1. Fenced code blocks (``` ... ```): keep normal multi-line blocks verbatim; unwrap
  //    single-line double-escaped fences while still protecting `"Hello\n"` literals inside.
  text = text.replace(/```[\s\S]*?```/g, (block) => stashFence(unwrapEscapedCodeFence(block)));
  // 2. Inline code spans (`...`).
  text = text.replace(/`[^`\n]+`/g, stash);
  // 3. Display and inline LaTeX math ($...$ and $$...$$).
  text = text.replace(/\$\$[\s\S]*?\$\$/g, stash);
  text = text.replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$/g, stash);
  // 4. Short quoted literals (e.g. C++ `"Hello\n"` or `'line\n'`) that aren't escaped Markdown wrappers.
  text = text.replace(/"[^"\n]{0,80}(?<!\\)\\n[^"\n]{0,40}"/g, (m) =>
    /\\n[ \t]*(?:#{1,6}\s|[-*+]\s|\||\\n)/.test(m) ? m : stash(m),
  );
  text = text.replace(/'[^'\n]{0,80}(?<!\\)\\n[^'\n]{0,40}'/g, (m) =>
    /\\n[ \t]*(?:#{1,6}\s|[-*+]\s|\||\\n)/.test(m) ? m : stash(m),
  );

  // Convert literal `\r\n` first, then literal `\n` line breaks.
  // Never touch `\n` immediately followed by a lowercase ASCII letter (protects bare LaTeX
  // commands like `\neq`, `\nabla`, `\nu`, `\newline` even if a model dropped `$...$`).
  text = text.replace(/(?<!\\)\\r\\n/g, (match, offset, src) => {
    const next = src[offset + match.length];
    return next && /[a-z]/.test(next) ? match : "\n";
  });

  // Structural Markdown breaks (including consecutive `\n\n`, headings, bullets, numbered lists,
  // tables, blockquotes, fences, horizontal rules, display math).
  text = text.replace(
    // eslint-disable-next-line no-control-regex
    /(?<!\\)\\n(?=[ \t]*(?:\\n|#{1,6}\s|[-*+]\s|\d+[.)]\s|\||>|```|\u0000S2E_FENCE_\d+\u0000|\$\$|---))/g,
    "\n",
  );
  // Also unwrap trailing literal `\n` right after a sentence/delimiter before capitalized prose,
  // bold labels, or end-of-line in chunks already confirmed to have escaped Markdown structure.
  text = text.replace(/(?<!\\)\\n(?=[ \t]*(?:\*\*|__|[A-Z][a-z]|[A-Z]{2,}\b|\n|$))/g, "\n");
  // Handle remaining consecutive `\n` left right behind a newly unwrapped break.
  text = text.replace(/(?<!\\)\\n(?=\n)/g, "\n");

  // Restore protected spans verbatim in reverse order (function replacer avoids `$` substitution).
  for (let i = saved.length - 1; i >= 0; i--) {
    const val = saved[i];
    text = text.replace(`\u0000S2E_FENCE_${i}\u0000`, () => val);
    text = text.replace(`\u0000S2E_KEEP_${i}\u0000`, () => val);
  }
  return text;
}

/** True when a line is a Markdown table divider row such as `| --- | :---: | ---: |`. */
export function isTableSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

/** Split a Markdown table row into trimmed cells while preserving escaped `\|` inside cells. */
export function splitTableRow(line: string): string[] {
  const inner = line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "");
  return inner.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

/**
 * Validate a single normalized notes chunk. Returns a rejection reason when a heading is
 * suspiciously long (>200 chars, e.g. a whole chapter collapsed onto one line) or when a
 * literal `\n` followed by `#`, `-`, or `|` still remains outside code blocks.
 */
export function noteMarkdownIssue(markdown: string): string | null {
  if (!markdown || typeof markdown !== "string") return "Notes are empty";
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let inFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    if (/^#{1,6}\s/.test(trimmed) && trimmed.length > MAX_NOTE_HEADING_LENGTH) {
      return `Heading exceeds ${MAX_NOTE_HEADING_LENGTH} characters (${trimmed.length} chars)`;
    }

    // Strip inline code spans so legitimate examples like `` `\n- ` `` do not trigger retries.
    const withoutInlineCode = line.replace(/`[^`]*`/g, "");
    if (/\\n[ \t]*[#\-|]/.test(withoutInlineCode)) {
      return "Contains literal \\n followed by #, - or |";
    }
  }
  return null;
}
