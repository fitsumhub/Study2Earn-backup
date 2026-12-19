/**
 * Turns what the learner types into an automatic action — slash commands
 * (`/quiz`, `/eli5 entropy`) and plain-language requests ("quiz me",
 * "make flashcards", "what should I study today?").
 */

export type RoutedInput =
  | { kind: "action"; actionId: string }
  | { kind: "prompt"; prompt: string; label: string };

export type SlashCommand = {
  name: string;
  hint: string;
  /** Takes a free-text argument, e.g. `/eli5 recursion`. */
  takesArg?: boolean;
};

export const SLASH_COMMANDS: SlashCommand[] = [
  { name: "plan", hint: "Personalised study plan from your progress" },
  { name: "review", hint: "Open the flashcards that are due now" },
  { name: "quiz", hint: "Generate more practice questions" },
  { name: "cards", hint: "Generate more flashcards" },
  { name: "notes", hint: "Structure smart notes with AI" },
  { name: "summary", hint: "Structured summary of the material" },
  { name: "explain", hint: "Explain a concept step by step", takesArg: true },
  { name: "eli5", hint: "Explain like I'm 5", takesArg: true },
  { name: "compare", hint: "Compare two ideas side by side", takesArg: true },
  { name: "mnemonic", hint: "Memory trick for a topic", takesArg: true },
  { name: "formulas", hint: "Key formulas & rules for the exam" },
  { name: "traps", hint: "Common exam traps & misconceptions" },
  { name: "predict", hint: "Predict likely exam questions" },
];

const PROMPTS: Record<string, (arg: string) => string> = {
  summary: () => "Give me a clear structured summary of the core concepts in this material.",
  explain: (a) =>
    `Explain ${a || "the hardest concept in this material"} step by step: intuition first, then the formal definition, then a worked example, then one check-your-understanding question.`,
  eli5: (a) =>
    `Explain ${a || "the main idea of this material"} like I'm 5, using one everyday analogy. Then give the proper definition in one sentence.`,
  compare: (a) =>
    `Compare ${a || "the two most easily confused concepts in this material"} in a table (definition, when to use, key difference, common mistake).`,
  mnemonic: (a) =>
    `Create 2 memorable mnemonics or memory tricks for ${a || "the key list in this material"}, and say why each works.`,
  formulas: () => "List the essential formulas, laws, and definitions I must know for exams.",
  traps: () => "What are the most common exam traps and misconceptions on this topic?",
  predict: () =>
    "Based on this material, predict the 8 most likely exam questions (mix of recall, application and reasoning) and give a short model answer for each.",
};

const NATURAL: Array<{ re: RegExp; actionId: string }> = [
  {
    re: /\b(quiz|test|examine|drill)\s+me\b|\b(make|create|generate|give|add)\b.*\b(quiz|practice (questions|exam)|mcq|questions)\b/i,
    actionId: "gen_more_quiz",
  },
  {
    re: /\b(make|create|generate|give|add|turn)\b.*\bflash ?cards?\b/i,
    actionId: "gen_more_cards",
  },
  {
    re: /\b(what|which)\b.*\b(should|do) i (study|review|revise)\b|\bstudy plan\b|\bplan my (study|revision|week|day)\b/i,
    actionId: "plan",
  },
  { re: /\b(review|revise)\b.*\b(due|cards?|today)\b|\bwhat'?s due\b/i, actionId: "review" },
  { re: /\b(structure|organi[sz]e|clean up)\b.*\bnotes\b/i, actionId: "regen_notes" },
];

export function matchingCommands(input: string): SlashCommand[] {
  if (!input.startsWith("/") || /\s/.test(input)) return [];
  const q = input.slice(1).toLowerCase();
  return SLASH_COMMANDS.filter((c) => c.name.startsWith(q));
}

export function routeInput(raw: string): RoutedInput | null {
  const text = raw.trim();
  if (!text) return null;

  if (text.startsWith("/")) {
    const [cmd, ...rest] = text.slice(1).split(/\s+/);
    const name = cmd.toLowerCase();
    const arg = rest.join(" ").trim();
    if (name === "plan") return { kind: "action", actionId: "plan" };
    if (name === "review") return { kind: "action", actionId: "review" };
    if (name === "quiz") return { kind: "action", actionId: "gen_more_quiz" };
    if (name === "cards" || name === "flashcards")
      return { kind: "action", actionId: "gen_more_cards" };
    if (name === "notes") return { kind: "action", actionId: "regen_notes" };
    const build = PROMPTS[name];
    if (build) return { kind: "prompt", prompt: build(arg), label: text };
    return null;
  }

  // Natural language — only for short, command-like messages so real
  // questions about a topic still go to the tutor untouched.
  if (text.length <= 90) {
    for (const { re, actionId } of NATURAL) if (re.test(text)) return { kind: "action", actionId };
  }
  return null;
}
