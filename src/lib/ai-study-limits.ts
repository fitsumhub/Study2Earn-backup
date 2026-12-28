/**
 * Size limits shared by the AI Study browser code and the server validators.
 * Keep both sides on these constants so a limit can never drift between them again.
 */

/** Largest single chat message the tutor server accepts, in characters. */
export const AI_TUTOR_MESSAGE_MAX_CHARS = 8000;

const CONTEXT_HEADER = "Loaded Study Material:\n";
const QUESTION_LABEL = "\n\nStudent Question: ";

/**
 * Builds the tutor message that carries the study material and the student's question.
 * The material is cut so the whole message fits the server limit; the question is never cut.
 * Returns null when the question alone cannot fit, so the caller can ask for a shorter one.
 */
export function buildTutorContextMessage(contextText: string, question: string): string | null {
  const fixed = CONTEXT_HEADER.length + QUESTION_LABEL.length + question.length;
  if (fixed > AI_TUTOR_MESSAGE_MAX_CHARS) return null;
  const room = AI_TUTOR_MESSAGE_MAX_CHARS - fixed;
  const material = contextText.slice(0, room);
  return `${CONTEXT_HEADER}${material}${QUESTION_LABEL}${question}`;
}

/** True when a server validation failure is the message-size check. */
export function isTutorTooLongError(message: string): boolean {
  return /too[ _]big/i.test(message) || message.includes('"too_big"');
}
