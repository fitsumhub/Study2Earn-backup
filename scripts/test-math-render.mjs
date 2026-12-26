/**
 * Formulas in notes: the real MarkdownRenderer, bundled and rendered to HTML. Saved notes with a
 * stray $$, a citation beside the math or LaTeX that does not parse must never show red source.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { makeHarness } from "./lib/test-kit.mjs";

const out = join(process.cwd(), "node_modules", ".cache", "s2e-math-test", "renderer.mjs");
mkdirSync(join(out, ".."), { recursive: true });
await build({
  entryPoints: ["src/components/ai-study/MarkdownRenderer.tsx"],
  outfile: out,
  bundle: true,
  format: "esm",
  platform: "node",
  jsx: "automatic",
  packages: "external",
  tsconfig: "tsconfig.json",
  logLevel: "warning",
});
const { MarkdownRenderer } = await import(pathToFileURL(out).href);
const html = (content) => renderToStaticMarkup(React.createElement(MarkdownRenderer, { content }));
/** What the reader sees: no tags, and without the MathML copy that keeps the source. */
const seen = (markup) =>
  markup.replace(/<span class="katex-mathml">.*?<\/math><\/span>/gs, "").replace(/<[^>]+>/g, " ");

const t0 = Date.now();
const h = makeHarness();
const clean = (markup) => {
  h.assert(!markup.includes("katex-error"), "red KaTeX error");
  h.assert(!/\\[a-zA-Z]+|\$\$/.test(seen(markup)), `LaTeX source shown: ${seen(markup).trim()}`);
};
const REPORTED = String.raw`\text{Resolution} = 1080 \times 1920\text{ pixels}$$ [Page 5]`;

await h.check("valid math renders as math", () => {
  for (const md of [
    String.raw`$$E = mc^2$$`,
    "$$\n\\frac{a}{b}\n$$",
    String.raw`Area is $\pi r^2$.`,
  ]) {
    const markup = html(md);
    h.assert(markup.includes('class="katex'), md);
    clean(markup);
  }
});

await h.check("the reported formula renders, with its citation outside the math", () => {
  for (const md of [
    REPORTED,
    `$$${REPORTED}`,
    `$$\n${REPORTED}`,
    `- ${REPORTED}`,
    `| ${REPORTED} |\n|---|\n| 1 |`,
  ]) {
    const markup = html(md);
    h.assert(markup.includes('class="katex'), `not rendered as math: ${md}`);
    h.assert(seen(markup).includes("p.5"), `citation lost: ${md}`);
    h.assert(!/<annotation[^>]*>[^<]*Page/.test(markup), `citation inside the math: ${md}`);
    clean(markup);
  }
});

await h.check("a citation after or inside closed math stays readable text", () => {
  for (const md of [
    String.raw`$$a^2 + b^2 = c^2$$ [Page 3]`,
    String.raw`$$a^2 + b^2 = c^2 [Page 3]$$`,
    String.raw`Then $x = 1 [Page 3]$ holds.`,
    String.raw`Then $$x = 1$$ [Page 3] holds.`,
  ]) {
    const markup = html(md);
    h.assert(seen(markup).includes("p.3"), md);
    h.assert(!/<annotation[^>]*>[^<]*Page/.test(markup), `citation inside the math: ${md}`);
    clean(markup);
  }
});

await h.check("a stray $$ does not swallow the notes that follow", () => {
  for (const md of [
    "$$\n\n### Next heading\nPlain sentence after.",
    "$$x = 1\n\nPlain sentence after.\n### Next heading",
    "Cost rises $$ quickly.\n\n### Next heading\nPlain sentence after.",
  ]) {
    const markup = html(md);
    h.assert(/<h3[\s>]/.test(markup), `heading lost: ${md}`);
    h.assert(seen(markup).includes("Plain sentence after."), md);
    clean(markup);
  }
});

await h.check("LaTeX that cannot be parsed becomes readable text", () => {
  for (const md of [
    String.raw`$$\frac{1}{$$`,
    String.raw`$$\notacommand{x} \times 3$$`,
    String.raw`Value $\text{speed} = \frac{d}{t$ here.`,
  ]) {
    clean(html(md));
  }
  h.assert(seen(html(String.raw`$$\notacommand \times 3$$`)).includes("×"), "symbols not kept");
});

await h.check("fallback text cannot inject markup", () => {
  h.assert(!html(String.raw`$$\bad{<img src=x onerror=alert(1)>$$`).includes("<img"), "raw tag");
});

await h.check("money and code are left alone", () => {
  h.assert(seen(html("Use `echo $$` to print the id.")).includes("echo $$"), "code span changed");
  h.assert(html("```\necho $$\n```").includes("echo $$"), "code block changed");
});

await h.check("section headings leave room for the bar above them", () => {
  for (const md of ["# One", "## Two", "### Three", "#### Four"])
    h.assert(html(md).includes("scroll-mt-"), md);
});

await h.check("citations become small page chips", () => {
  for (const [md, label, title] of [
    ["Pixels. [Page 3]", "p.3", "Page 3"],
    ["Pixels. [Page 1, Page 2]", "p.1, 2", "Pages 1, 2"],
    ["Pixels. [Page 7, 8]", "p.7, 8", "Pages 7, 8"],
    ["Pixels. [Pages 4-6]", "p.4\u20136", "Pages 4\u20136"],
    ["Pixels. [Page 4 \u2013 Page 6]", "p.4\u20136", "Pages 4\u20136"],
    ["Pixels. [Slide 4]", "slide 4", "Slide 4"],
    ["- **Bold claim [Page 2]**", "p.2", "Page 2"],
    ["*Italic claim [Page 2]*", "p.2", "Page 2"],
    ["### Heading [Page 9]", "p.9", "Page 9"],
    ["| A [Page 9] |\n|---|\n| b |", "p.9", "Page 9"],
  ]) {
    const markup = html(md);
    const chip = markup.match(
      /<span class="s2e-cite[^"]*whitespace-nowrap[^"]*" title="([^"]*)">([^<]*)<\/span>/,
    );
    h.assert(chip, `no chip: ${md}`);
    h.eq(chip[2], label, md);
    h.eq(chip[1], title, md);
    h.assert(!/\[(Page|Slide)/.test(seen(markup)), `brackets left: ${md}`);
  }
});

await h.check("other bracketed text is not mistaken for a citation", () => {
  for (const md of [
    "See [Page 3](https://example.com/x).",
    "See [Page 5 of the report].",
    "Use `[Page 3]` here.",
    "The list [1, 2] stays.",
  ]) {
    h.assert(!html(md).includes("s2e-cite"), md);
  }
});

await h.check("a display formula is labelled Formula", () => {
  const text = seen(html("$$E = mc^2$$"));
  h.assert(text.includes("Formula"), text);
  h.assert(!/Axiom|Derivation/.test(text), text);
});

const quiz = (content) =>
  renderToStaticMarkup(React.createElement(MarkdownRenderer, { content, hideAnswers: true }));

await h.check("a question with an answer hides the answer behind a toggle", () => {
  for (const md of [
    "- Question: What is a pixel? Answer: The smallest picture element. [Page 5]",
    "1. **Question:** What is a pixel? **Answer:** The smallest picture element. [Page 5]",
    "* **Question 2**: What is a pixel? *Answer*: The smallest picture element. [Page 5]",
    "**Question: What is a pixel?** Answer: The smallest picture element. [Page 5]",
    "Question: What is a pixel? — Answer: The smallest picture element. [Page 5]",
    "1. Question: What is a pixel?\n   Answer: The smallest picture element. [Page 5]",
    "- **Question:** What is a pixel?\n\n  - **Answer:** The smallest picture element. [Page 5]",
  ]) {
    const markup = quiz(md);
    const button = markup.match(/<button[^>]*aria-expanded="false"[^>]*aria-controls="([^"]+)"/);
    h.assert(button, `no toggle: ${md}`);
    h.assert(markup.includes("Show answer"), md);
    const answer = markup.match(/<div id="([^"]+)" hidden=""[^>]*>(.*?)<\/div>/s);
    h.assert(answer && answer[1] === button[1], `toggle does not control the answer: ${md}`);
    h.assert(answer[2].includes("smallest picture element"), `answer missing: ${md}`);
    const shown = seen(markup.replace(answer[0], ""));
    h.assert(shown.includes("What is a pixel?"), `question missing: ${md}`);
    h.assert(!shown.includes("smallest picture"), `answer visible: ${md}`);
    h.assert(!/\*|Answer:/.test(shown), `marks left: ${shown}`);
  }
});

await h.check("Amharic question and answer items get the same toggle", () => {
  const markup = quiz("- ጥያቄ፦ ፒክሰል ምንድን ነው? መልስ፦ ትንሹ የምስል ክፍል።");
  h.assert(markup.includes('aria-expanded="false"'), markup);
});

await h.check("items that are not a question with an answer are left as they were", () => {
  for (const md of [
    "- Question: What is a pixel?",
    "- What is a pixel? (answer below)",
    "- The answer: forty two.",
    "Questions like this: Answer: none.",
    "1. Question: What is a pixel?\n2. Another item",
  ]) {
    h.eq(quiz(md), html(md), md);
  }
});

await h.check("without the option the answer stays visible (exports, chat)", () => {
  const markup = html("- Question: What is a pixel? Answer: The smallest element.");
  h.assert(!markup.includes("<button"), "toggle without the option");
  h.assert(seen(markup).includes("The smallest element."), markup);
});

h.finish(t0);
