/**
 * Unit tests for AI Smart Notes markdown normalization, heading validation, and chunk retry.
 *
 * Run:
 *   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-ai-markdown.mjs
 */
import assert from "node:assert/strict";

import {
  isTableSeparatorRow,
  normalizeAiMarkdown,
  noteMarkdownIssue,
  splitTableRow,
} from "../src/lib/aplus/markdown.ts";
import { completeJson, NOTES_JSON_SCHEMA, parseModelJson } from "../src/lib/aplus/aplus.server.ts";
import { makeHarness } from "./lib/test-kit.mjs";

const t0 = Date.now();
const { check, eq, finish } = makeHarness();

await check("repairs escaped headings into real line breaks", async () => {
  const input =
    "## Ch3 Control Statements-1\\n### Selection Statements\\nIf statements branch execution.\\n### Loops\\nRepeat while true.";
  const out = normalizeAiMarkdown(input);
  eq(
    out,
    "## Ch3 Control Statements-1\n### Selection Statements\nIf statements branch execution.\n### Loops\nRepeat while true.",
  );
  eq(noteMarkdownIssue(out), null);
});

await check("repairs escaped bullets and numbered lists", async () => {
  const input =
    "## Control Flow\\n- if statement\\n- switch statement\\n* ternary\\n1. Check condition\\n2. Run branch";
  const out = normalizeAiMarkdown(input);
  eq(
    out,
    "## Control Flow\n- if statement\n- switch statement\n* ternary\n1. Check condition\n2. Run branch",
  );
  eq(noteMarkdownIssue(out), null);
});

await check("repairs escaped markdown tables", async () => {
  const input =
    "### Comparisons\\n| Construct | Purpose |\\n| --- | --- |\\n| if | Single branch |\\n| while | Loop |";
  const out = normalizeAiMarkdown(input);
  eq(
    out,
    "### Comparisons\n| Construct | Purpose |\n| --- | --- |\n| if | Single branch |\n| while | Loop |",
  );
  eq(noteMarkdownIssue(out), null);
});

await check('leaves C++ string literal "Hello\\n" unchanged (in code and in prose)', async () => {
  const fenced = '```cpp\ncout << "Hello\\n";\n```';
  eq(normalizeAiMarkdown(fenced), fenced);

  const inline = 'Use `printf("Hello\\n");` to print a newline.';
  eq(normalizeAiMarkdown(inline), inline);

  const bare = 'The C++ example outputs "Hello\\n" and then exits.';
  eq(normalizeAiMarkdown(bare), bare);

  // Even inside a chapter that DOES have escaped markdown breaks elsewhere:
  const mixed = '## Output\\nThe statement cout << "Hello\\n"; prints Hello.\\n### Next\\nDone.';
  eq(
    normalizeAiMarkdown(mixed),
    '## Output\nThe statement cout << "Hello\\n"; prints Hello.\n### Next\nDone.',
  );
});

await check("leaves LaTeX \\neq, \\nabla, and \\nu unchanged (in math and bare)", async () => {
  const math = "Given $x \\neq 0$, gradient $\\nabla f$, and frequency $\\nu$:\n\n$$a \\neq b$$";
  eq(normalizeAiMarkdown(math), math);

  const mixed =
    "### Formulas\\nCondition $x \\neq 0$ and \\nabla f and \\nu remain intact.\\n- Check sign";
  eq(
    normalizeAiMarkdown(mixed),
    "### Formulas\nCondition $x \\neq 0$ and \\nabla f and \\nu remain intact.\n- Check sign",
  );
});

await check("leaves normal markdown unchanged", async () => {
  const normal = [
    "## Ch3 Control Statements-1",
    "",
    "### Learning objectives",
    "- Trace `if`/`else` branches",
    "- Compare `while` and `do-while`",
    "",
    "| Keyword | Description |",
    "| --- | --- |",
    "| `break` | Exits the loop |",
    "",
    "```cpp",
    'cout << "Hello\\n";',
    "```",
    "",
    "Math: $a \\neq b$, $\\nabla f$, $\\nu$.",
  ].join("\n");
  eq(normalizeAiMarkdown(normal), normal);
  eq(noteMarkdownIssue(normal), null);
});

await check(
  "repairs double-escaped JSON output matching Ch3 Control Statements-1 bug",
  async () => {
    const doubleEscapedJson = JSON.stringify({
      markdown:
        '## Ch3 Control Statements-1\\n\\n### 1. Selection [Page 51]\\nBranching controls flow when $x \\neq 0$.\\n- `if` statement\\n- `switch` statement\\n\\n### 2. Iteration [Page 52]\\n| Loop | Condition |\\n| --- | --- |\\n| `while` | Pre-test |\\n\\nExample: `cout << "Hello\\n";`',
    });
    const parsed = JSON.parse(doubleEscapedJson);
    assert(parsed.markdown.includes("\\n###"), "JSON.parse keeps double-escaped literal \\n");

    const repaired = normalizeAiMarkdown(parsed.markdown);
    const blocks = repaired.split(/\n(?=###\s)/).filter((b) => b.trim());
    eq(blocks.length, 3, "chapter should split cleanly into title + 2 sections");
    assert(repaired.includes("$x \\neq 0$"), "LaTeX preserved");
    assert(repaired.includes('cout << "Hello\\n";'), "C++ newline literal preserved");
    eq(noteMarkdownIssue(repaired), null);
  },
);

await check(
  "noteMarkdownIssue rejects headings >200 chars and remaining literal \\n before #, - or |",
  async () => {
    const giantHeading = `## ${"A".repeat(205)}\n\nBody text.`;
    assert(
      /200/.test(noteMarkdownIssue(giantHeading) ?? ""),
      "must reject heading longer than 200 chars",
    );
    assert(
      noteMarkdownIssue("## Short heading\\n### Sub") !== null,
      "must reject literal \\n followed by #",
    );
    assert(noteMarkdownIssue("Intro\\n- Bullet") !== null, "must reject literal \\n followed by -");
    assert(noteMarkdownIssue("Col\\n| a | b |") !== null, "must reject literal \\n followed by |");
    eq(
      noteMarkdownIssue('```cpp\nconst s = "x\\n- y";\n```'),
      null,
      "code-fenced literal \\n- must be allowed",
    );
    eq(
      noteMarkdownIssue("Use `\\n-` in examples."),
      null,
      "inline-code literal \\n- must be allowed",
    );
  },
);

await check("completeJson rejects and retries a notes chunk with a >200-char heading", async () => {
  let calls = 0;
  const route = [
    {
      provider: "gemini",
      apiKey: "test-key",
      baseUrl: "https://example.invalid",
      model: "test-model",
      source: "caller",
      rpm: 0,
    },
  ];
  const res = await completeJson(
    route,
    "notes",
    "prompt",
    {
      textKey: "markdown",
      schema: NOTES_JSON_SCHEMA,
      validate: (d) => noteMarkdownIssue((d && d.markdown) || ""),
    },
    {
      skipQuotaSync: true,
      recordMetricImpl: async () => {},
      callImpl: async (_r, _m, _p, opts) => {
        calls += 1;
        const text =
          calls === 1
            ? JSON.stringify({ markdown: `## ${"Long heading ".repeat(25)}` })
            : JSON.stringify({
                markdown:
                  "## Ch3 Control Statements-1\\n\\n### Overview\\nValid notes with clean line breaks and $x \\neq 0$.",
              });
        const reply = { text, inTokens: 10, outTokens: 20 };
        const problem = opts.check?.(reply);
        if (problem) return { text: "", finish: "validation_retry", inTokens: 10, outTokens: 20 };
        return reply;
      },
    },
  );
  eq(calls, 2, "must retry once after rejecting giant heading");
  assert(
    res.data.markdown.includes("\n\n### Overview\n"),
    "second attempt must be normalized before returning",
  );
  eq(noteMarkdownIssue(res.data.markdown), null);
});

await check(
  "unwraps single-line double-escaped fenced code blocks while preserving string literals",
  async () => {
    const input =
      '## Code Example\\n```cpp\\nint x = 1;\\ncout << "Hello\\n";\\nreturn 0;\\n```\\n### Notes';
    const out = normalizeAiMarkdown(input);
    eq(out, '## Code Example\n```cpp\nint x = 1;\ncout << "Hello\\n";\nreturn 0;\n```\n### Notes');
    eq(noteMarkdownIssue(out), null);
  },
);

await check(
  "table helpers preserve escaped pipes, handle missing trailing pipe, and detect divider rows",
  async () => {
    assert(isTableSeparatorRow("| --- | :---: | ---: |"));
    assert(!isTableSeparatorRow("| if | Single branch |"));
    assert.deepEqual(splitTableRow("| A \\| B | C |"), ["A | B", "C"]);
    assert.deepEqual(splitTableRow("| Loop | Condition"), ["Loop", "Condition"]);
  },
);

await check("parseModelJson normalizes double-escaped markdown directly", async () => {
  const raw = JSON.stringify({ markdown: "## Title\\n### Part\\n- item 1\\n- item 2" });
  const parsed = parseModelJson(raw, { textKey: "markdown" });
  eq(parsed.markdown, "## Title\n### Part\n- item 1\n- item 2");
});

finish(t0);
