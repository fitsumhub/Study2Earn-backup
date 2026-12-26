export const AI_UNAVAILABLE_MESSAGE =
  "The AI is unavailable right now, so nothing was generated. Please try again in a few minutes.";

/**
 * The study generators have an offline stand-in for when no AI provider answers: fixed filler that
 * has little or nothing to do with the student's material. The endpoints report the failure instead
 * of handing that over, so no screen can present it (or save it) as the AI's work.
 */
export function requireAiResult<T extends { source?: string }>(result: T, reason?: string): T {
  if (result.source !== "ai")
    throw new Error(reason ? `AI generation failed: ${reason}` : AI_UNAVAILABLE_MESSAGE);
  return result;
}
