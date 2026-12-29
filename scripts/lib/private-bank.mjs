/**
 * Made-up private questions for tests: a chapter pays XP only when its published bank holds enough
 * questions that are not in the source code (src/server/services/paid-questions.server.ts).
 */
const NOUNS = [
  "lantern",
  "harbour",
  "compass",
  "orchard",
  "granite",
  "violin",
  "meadow",
  "furnace",
  "satchel",
  "beacon",
  "canopy",
  "ledger",
  "quarry",
  "saddle",
  "turbine",
  "vessel",
  "willow",
  "anvil",
  "bridge",
  "cellar",
  "dynamo",
  "ember",
  "fountain",
  "glacier",
];

export function privateBank(tag, count = 24) {
  return Array.from({ length: count }, (_, i) => ({
    id: `${tag}-private-${i + 1}`,
    question: `In the ${tag} test bank, which token was paired with the ${NOUNS[i % NOUNS.length]} number ${i + 1}?`,
    options: ["north", "south", "east", "west"].map((side) => `${tag} ${side} token ${i + 1}`),
    correctIndex: (i * 7 + (i >> 2)) % 4,
    explanation: `Token ${i + 1} is defined by the test.`,
  }));
}

/** One published exam entry with a private bank. */
export function paidExam(courseId, chapterId, extra = {}) {
  return {
    id: `EX-PRIVATE-${courseId}-${chapterId}`,
    courseId,
    chapterId,
    title: "Private test exam",
    published: true,
    questions: 10,
    duration: 25,
    passScore: 60,
    questionBank: privateBank(`${courseId}-${chapterId}`),
    ...extra,
  };
}

/** Put these exams in the publish row, as an admin's save would leave it. */
export async function publishPaidExams(run, entries) {
  await run(
    `insert into published_state (key, value, updated_by) values ('admin.exams', $1::jsonb, null)
     on conflict (key) do update
       set value = excluded.value, revision = published_state.revision + 1, updated_at = now()`,
    [JSON.stringify({ json: JSON.stringify(entries) })],
  );
}
