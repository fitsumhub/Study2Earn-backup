# Exam question storage: where questions live now, and a proposal

Written for: the owner, who decides whether to approve building the proposal below. **The tables proposed here are not built.**

> Update, 2026-12-29: admin question edits now do reach students, and a chapter pays XP only from
> private questions in the published bank (`src/server/services/paid-questions.server.ts`). See
> "Exams that pay XP" in `DEPLOY.md`.

The numbers come from `scripts/exam-question-report.mjs` (read-only) and were run on 2026-12-28.

## 1. Where questions live today

| Kind | Count (142 chapters) | Where it is stored | Who can change it | Reaches students? |
|---|---|---|---|---|
| Hand-written | 7,100 (50 per chapter) | Bank modules in `src/lib/exam-banks/`, loaded at server start; the originals are in git | Developers, by a code change | Yes: the paper builder reads them (`poolFor` in `mock-exams.server.ts`) |
| Generated | 60,108 across 102 chapters (the 6 exit courses have none) | Built in memory from the course specs in `src/lib/question-gen/courses/` and cached per server process. Not stored in the database | Developers, by changing the generator or specs (`GENERATOR_VERSION`) | Yes, the same way |
| Admin question edits | `questionBank` inside each exam in the `admin.exams` publish row | Written first to this browser's store `study2earn-admin-data` (`writeAdminData`, `admin-store.ts`). "Save changes" then publishes the whole `admin.exams` array to `published_state` | Admins, in the exam editor | **No.** The server stores and checks them (`published.server.ts`), but nothing that builds a paper reads them |
| Served paper | Per attempt | `mock_exam_attempts.paper` (the questions served) and `answers`; correct answers stay on the server until submit | The system | Only the student's own attempt |

Consequences:
- An admin can edit a question and see it saved, and students will never see the change. I found no warning in the exam editor (checked in the code, not in the browser). The empty Questions preview says "Add questions in the Questions tab to preview how students will see this exam" (`exam-manager-sheet.tsx`, about line 418), which suggests the opposite.
- Anything not published with "Save changes" exists only in that browser's store.
- Served questions have positional IDs: hand-written `…-q12`, generated `…-g340` (`exam-banks/types.ts`, `question-gen/build.ts`). They change when a bank is reordered or the generator changes, so a past attempt cannot reliably point back to the question it was served. Admin questions have their own client-side `id`, which the paper builder never reads.

## 2. What the report found

- Served pools (what a student's paper is drawn from): 65,720 questions in total. For the 102 chapters with generated questions, a pool ranges from **125 to 1,000**; only **30** chapters reach the 1,000 target. The earlier note of "950 generated per chapter" is wrong for most chapters.
- Repeated stems inside the served pools: **2,529** extra copies (normalised: case and punctuation ignored). The duplicate guard in `combineQuestionPool` only checks generated questions against hand-written ones, so generated questions can repeat each other.
- Generated questions whose stem repeats a hand-written stem: 19 in the raw generator output. The served pool already excludes them.
- Hand-written repeats: 10 extra copies inside the banks.
- **A student can get the same stem twice in one paper.** Measured (read-only, 200 papers per chapter, all 142 chapters): `pickExamQuestions` (`question-gen/select.ts`) skips a repeated question ID and prefers new topics, but it never compares stem text. 8-question papers repeated a stem 109 times in 28,400; 25-question papers 1,927 times in 28,400. 75 chapters had at least one repeating 25-question paper. The worst, `moral-citizenship:ch-1` (pool 126), repeated a stem in 88 of 200 such papers. Not checked: 50-question papers.

## 3. Proposal (for approval; nothing built)

**Tables** (new migration, after approval):
- `exam_questions`: `id` (stable UUID), `course_id`, `chapter_id`, `origin` (`hand-written` or `generated`), `stem`, `options` (jsonb), `correct_index`, `explanation`, `stem_key` (normalised stem, unique per chapter), `status` (`live`, `draft`, `retired`), `version` (int), `created_at`, `updated_at`, `updated_by`.
- `exam_question_versions`: `question_id`, `version`, `snapshot` (jsonb), `changed_by`, `changed_at`. Every edit writes a version; nothing is overwritten silently.

**Import (one time, idempotent):** create one row per current hand-written question and per generated question, with `stem_key` as the uniqueness key. Re-running the import changes nothing. The repo files stay as the archive.

**Attempts:** keep `mock_exam_attempts.paper` as the snapshot of what was served, and add the question IDs inside it. Past attempts keep their questions even after an edit or a generator change.

**Admin editor:** saves to the server through an API with an optimistic `version` check (a stale save is refused). Editing creates a new version. Questions are **retired**, not deleted. The browser store no longer holds questions.

**Student picker:** reads only `status = 'live'` for the chapter, hand-written first. A repeated `stem_key` is never served in the same pool.

**Answers:** `correct_index` never leaves the server before submit. The existing test "correct answers never reach the browser before the student submits" must keep passing.

**Limits and risks:**
- About 67,000 rows, with 1,000-row pools at most per chapter. This is well within Postgres limits, but the import must be checked on a copy first.
- The generator output changes when its code changes. The import freezes the current output, so the generator then becomes a source for new questions only.
- Until this is built, admin question edits stay invisible to students. The editor should say so, or be hidden.

## 4. Decisions needed from the owner

1. Can admins edit **generated** questions, or only hand-written ones?
2. Retire, or allow hard delete? (This proposal retires.)
3. Which copy of a repeated stem to keep when de-duplicating: the hand-written one, or the first one imported?
4. Keep the 1,000-per-chapter target, or accept the real pool sizes (125 to 1,000) and say so in the UI?

## 5. Tests to add with the build

- Import is idempotent (run twice, same row count and IDs).
- A chapter's served pool has no repeated `stem_key`, and no paper drawn from it repeats one (this is the case the measurement above found failing today).
- A retired question is never served; an edited question serves its new version to new attempts only.
- A past attempt's `paper` is unchanged after an edit.
- Admin save with a stale `version` is refused.
- The paper and API responses never contain `correct_index` before submit.
