/**
 * "Question: … Answer: …" items in notes, so the answer can be hidden until the student asks.
 * Also reads the Amharic labels (ጥያቄ / መልስ).
 */

const MARK = String.raw`(?:\*\*|__|\*|_)?`;
const COLON = "[:：፡፦]";
const QUESTION = new RegExp(
  String.raw`^\s*${MARK}\s*(?:question|ጥያቄ)(?:\s*\d+)?\s*${MARK}\s*${COLON}\s*`,
  "i",
);
const ANSWER = new RegExp(String.raw`${MARK}\s*(?:answer|መልስ)\s*${MARK}\s*${COLON}\s*`, "gi");
const ANSWER_LINE = new RegExp(
  String.raw`^\s*(?:[-*]\s+)?${MARK}\s*(?:answer|መልስ)\s*${MARK}\s*${COLON}`,
  "i",
);

/** Drop the bold marker left without its partner when a label was cut out of a bold span. */
function balanced(text: string): string {
  const value = text.trim();
  if ((value.match(/\*\*/g)?.length ?? 0) % 2 === 0) return value;
  const at = value.lastIndexOf("**");
  return (value.slice(0, at) + value.slice(at + 2)).trim();
}

export function splitQuestionAnswer(text: string): { question: string; answer: string } | null {
  const start = text.match(QUESTION);
  if (!start) return null;
  const rest = text.slice(start[0].length);
  // The last "Answer:" wins: the question itself may mention an answer.
  const label = [...rest.matchAll(ANSWER)].pop();
  if (!label) return null;
  const question = balanced(rest.slice(0, label.index).replace(/\s*[|–—-]\s*$/, ""));
  const answer = balanced(rest.slice(label.index + label[0].length).replace(/^\*\*\s+/, ""));
  return question && answer ? { question, answer } : null;
}

/**
 * A question whose answer is written on the next line: returns both joined and the line after
 * them, otherwise the item unchanged.
 */
export function withAnswerLine(
  item: string,
  lines: string[],
  next: number,
): { text: string; next: number } {
  if (!QUESTION.test(item) || splitQuestionAnswer(item)) return { text: item, next };
  let at = next;
  while (at < lines.length && !lines[at].trim()) at++;
  if (at >= lines.length || !ANSWER_LINE.test(lines[at])) return { text: item, next };
  return { text: `${item} ${lines[at].trim().replace(/^[-*]\s+/, "")}`, next: at + 1 };
}
