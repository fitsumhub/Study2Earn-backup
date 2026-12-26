/**
 * Which courses have a hand-written question bank. A plain list, so pages can ask without
 * importing the loader: anything that imports the loader ships every bank, answers included,
 * to the browser. The banks are used by the server only.
 *
 * scripts/test-money.mjs checks that this list matches the loader.
 */
const CURATED_COURSES: ReadonlySet<string> = new Set([
  "emerging-tech",
  "general-physics",
  "inclusiveness",
  "general-biology",
  "math-natural",
  "math-social",
  "english-i",
  "english-ii",
  "physical-fitness",
  "moral-citizenship",
  "economics",
  "global-affairs",
  "geography-ethiopia",
  "general-psychology",
  "entrepreneurship",
  "anthropology",
  "exit-cs",
  "exit-se",
  "exit-accounting",
  "exit-management",
  "exit-law",
  "exit-nursing",
]);

export function hasCuratedBank(courseId: string): boolean {
  return CURATED_COURSES.has(courseId);
}
