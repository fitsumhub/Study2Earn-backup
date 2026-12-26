# Next session: finish the A+ Freshman completion work

Paste everything below the line into a new Claude Code session opened in this folder.

---

You are continuing unfinished work on the A+ Freshman / Study2Earn platform (TanStack Start, React 19,
Vite 7, TypeScript strict, Tailwind v4) in `c:\Users\ROG\Study2Earn-backup`. Complete the remaining
tasks below. Do not re-plan or rebuild what is listed as done. Work autonomously; ask only when a
decision is truly mine to make.

## Rules (keep all of them)

- **Do not commit or push.** Do not reset, discard, revert or overwrite existing work.
- **Another editor is active in this repo.** Re-read any shared file just before editing it. Make small,
  targeted edits. Don't touch `src/components/admin/sections/ads-section.tsx` (theirs, unfinished; its
  6 TypeScript errors are theirs).
- **Privacy:** `scripts/test-website-logic.mjs` and `src/lib/auth-data.ts` contain my email. Never
  name them in shell commands (a plugin blocks it); use Read/Grep/Edit only. Run that test as
  `npm test` or `npm run test:logic`. Never send my email or personal data to outside services.
- **Dev server:** mine runs on port 3002. Don't stop or duplicate it. Stop only processes you start.
- **Browser:** prefer the headless harness (`scripts/lib/headless-chrome.mjs`, `scripts/lib/test-kit.mjs`)
  over my real Chrome. Never click "Try the demo workspace" in my browser. If you test dark mode in my
  browser, restore localStorage `study2earn-theme` to `"light"` afterwards.
- **Test accounts:** only on localhost; generate them or take them from project seed files, record them
  in seed/example config, never print passwords in chat.
- **No AI quota:** don't spend Gemini/AI calls without my permission.
- **Honesty:**
  - No invented numbers, students, testimonials or "verified/official" claims, and no implied link to
    the Ministry of Education.
  - Don't label generated questions as past papers.
  - Never mark a question "academically verified".
  - Never claim a test passed unless you ran it.
- **Don't change the logo** without asking. The "Admin" demo chip and the "Admin & Academic Developer
  Console" link must show only in development (`import.meta.env.DEV`).
- **Running scripts:** run from the project root with
  `node --experimental-strip-types --import ./scripts/register-loader.mjs <script>`. The relative
  `./scripts/...` path matters. Filter the deprecation noise with `grep -v -i deprecat`.

## State as of 2026-12-22 (done; don't redo)

### Question banks
- The generators live in `src/lib/question-gen/`. Every freshman chapter serves hand-written questions
  first, then generated ones, up to 1,000 (`combineQuestionPool`). Uniqueness is strict: a chapter
  whose content can't fill 1,000 genuinely different questions gets fewer, never repeats.
- All 16 freshman courses now have generators. Anthropology was added this session
  (`courses/anthropology.ts`, registered in `index.ts` LOADERS); its pools are 309–726 per chapter.
- **Last full run** (`scripts/check-question-gen.mjs`): PASS, 0 integrity problems.
  - **Pools:** 142 chapters (102 freshman + 40 exit sets, hand-written only, 50 each). 30 freshman
    chapters are at 1,000.
  - **Served questions:** 65,720 (7,100 hand-written + 58,620 generated).
  - **Answer checker:** arithmetic re-done 33,578, unverified 25,042, failed 0. "Recomputed" is 0
    because no solvers exist.
  - **Review flags:** 129 × "option within 0.5%" (mostly deliberate wrong-method distractors) and
    7 × "answer wording in question" (false positives).
  - **Correct-answer position on served papers:** A 25.1%, B 25.3%, C 25.0%, D 24.7%.
- **Lowest freshman pools:**

  | Chapter | Pool |
  |---|---|
  | english-i/ch-2 | 125 |
  | moral-citizenship/ch-1 | 126 |
  | general-biology/ch-6 | 131 |
  | english-ii/ch-4 | 135 |
  | general-biology/ch-2 | 142 |
  | general-biology/ch-8 | 156 |
  | inclusiveness/ch-2 | 158 |
  | emerging-tech/ch-4 | 176 |
  | general-psychology/ch-1 | 193 |
  | english-ii/ch-5 | 204 |

- **Raised this session:** inclusiveness/ch-1 from 110 to 428; emerging-tech/ch-6 from 108 to 579.
- **Capped as artificial diversity:**
  - emerging-tech `unit-order` and `strongest-password`, via `concept` keys;
  - fixed biology genetics grammar;
  - fixed sentence-start "a" before genotypes;
  - the checker now catches equal options in different forms ("0.5" vs "1/2").

### Exam system
- **Paper rules** (`src/lib/exam-paper.ts`, mine): lengths (course standard, 25, 50), timing at the
  same pace per question, `drawPaper`, `poolFingerprint`, `restorePaper` (snapshot → fingerprint →
  legacy), `scorePaper`.
- **Saved sessions** store `paper` and `poolVersion`.
- **XP history:** attempts past 50 move to an archive and still count.
- **Recording is a plain function:** `recordExamAttempt()` and `readExamTotals()` in
  `src/hooks/use-exam-progress.ts`; the hook calls them.
- **Tests:** `scripts/test-exam-paper.mjs` passed 28/28. It covers all 102 chapter pools, papers,
  resume, scoring, XP (no double award, the 50-attempt archive, tamper clamps) and the checker.

### Misleading claims already fixed
- Edited files:
  - `site-chrome.tsx` footer ticker;
  - `routes/help.tsx`;
  - `chapter-meta.ts`;
  - `site-content-store.ts` defaults;
  - `exam-data.ts` (exit titles are now "… Practice Set");
  - `curriculum-question-engine.ts` (no invented labels; the same questions for every university);
  - `AIStudyHeader.tsx`;
  - `rewards.index.tsx`;
  - `leaderboard.tsx`;
  - `FrameDressingRoom.tsx`;
  - `CertificateArtwork.tsx`;
  - `seo-metadata.ts`;
  - `exams.index.tsx`;
  - `exams.$courseId.index.tsx`;
  - `SourceBadge.tsx`;
  - `use-ai-study-flow.ts`;
  - `loginI18n.ts`.
- Tests were updated in `test-website-logic.mjs` and `test-sign-in-hero.mjs`.
- **Still unchanged (decide or fix):**
  - `routes/index.tsx`: "${uni.students} active scholars" and "Access the full MoE curriculum";
  - StudySetNotesTab: "MoE Exit Blueprint";
  - admin: "Seed Official MoE Curricula?" and "25 Questions (Full Exit Exam Blueprint)";
  - `rewards.index.tsx` ~line 1190: "Simulate exit exams under real timed pressure";
  - hero lines: "2017 E.C. Exit Exam prep" and "Based on the MoE freshman curriculum";
  - AIStudyHeader labels: "MoE Curriculum Library" and "Browse MoE Textbooks".
- Saved admin copies of the site content still hold the old text; only the defaults changed.

## Tasks, in order

### 1. Clean-ups (small)
1. `npx prettier --write src/lib/question-gen/build.ts`. ESLint reports 2 formatting errors there.
2. Fix the summary line in `scripts/check-question-gen.mjs`:
   - list the exit sets apart from the freshman "below 1,000" list;
   - rank "lowest pools" by freshman chapters only.
   Read the file first: it changed on disk, and an earlier edit for this failed.
3. Add npm scripts by re-reading `package.json` and inserting lines only:
   - `"test:exam-paper": "node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-exam-paper.mjs"`
   - `"check:questions": "node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/check-question-gen.mjs"`
4. Run and record the results:
   - `npx tsc --noEmit -p .` (expect only ads-section errors);
   - `npx eslint` on changed files;
   - `npx prettier --check` on changed files;
   - `npm test`;
   - `npm run test:exam-paper`;
   - `npm run check:questions`;
   - `npm run test:sign-in-hero`;
   - the platform suites.
   `test:aplus` was already failing before this work; keep it apart from new failures.

### 2. Login landing page (/login), spec section 8
- Files: `src/components/auth-shell.tsx` (~2,100 lines), `src/components/auth/sign-in-hero.tsx`,
  `src/components/landing/*`, `src/content/loginI18n.ts`, `src/lib/auth-store.ts`.
- Finish it as professional, responsive and mobile-first, keeping the existing design system and auth
  architecture and the A+ Freshman branding. It needs:
  - login and registration through the existing auth;
  - a show/hide password control;
  - field validation and clear error messages (keep the generic "Email or password is incorrect.");
  - loading states and disabled double-submit;
  - password recovery (reset-password routes already exist);
  - Google sign-in only if already supported;
  - accessibility: labels, focus order, aria-live errors, contrast and keyboard use.
- Test the full flow headless on localhost with a generated test account. Cover register, log in,
  wrong password, log out and reset, on mobile (375 px) and desktop, in light and dark.

### 3. Build and browser checks
- Run `npm run build` and record warnings or errors.
- Exam checks with the headless harness, for at least one chapter of every freshman course:
  - start at 8/10, 25 and 50 questions;
  - answer, reload, and confirm resume shows the same paper;
  - discard, submit, see the score, and see XP once;
  - submit again and get no extra XP;
  - empty, loading and error states;
  - mobile and desktop, light and dark.
- Check the console for errors.

### 4. Performance and security review (write findings and fix what is reasonable)
- Answer keys are client-side by architecture: the generators and hand-written banks ship to the
  browser and grading is local. Document this honestly; don't claim server-side protection.
- Check that a course's generator loads only when that course is opened (lazy LOADERS).
- Measure the time to build one chapter pool plus `checkedCount` (the checker over ≤ 1,000 questions)
  in the exam taker.
- Review:
  - auth and authorization for admin routes;
  - input validation and API error handling;
  - unnecessary requests;
  - console errors.

### 5. Optional, only if time allows: raise the lowest freshman chapters
- Take them from the table above.
- Use new, accurate content: scenario classifications (`labelGen`), rule-based items with explicit
  `concept` keys, or multi-step calculations with hypothetical numbers.
- **No artificial diversity:**
  - don't repeat one fact with new wrong options or a new random subset;
  - cap any generator whose items all test the same fact with a coarse `concept` key.
- After each change, run `check:questions`, `test:exam-paper` and the stem-repeat scan.

### 6. Final report, with exact numbers from commands you actually ran
- **Question banks:**
  - courses, chapters and pool sizes (hand-written vs generated), plus the chapters below 1,000;
  - answer-position spread and diversity (distinct stems, largest generator share);
  - checker groups: arithmetic re-done, unverified (needs teacher review), failed, review flags;
  - none of them counts as academically verified.
- **Exam, auth, browser and responsive results.**
- **Performance and security findings.**
- **Files changed,** marking other editors' files that I edited.
- **Limits and deployment readiness.**
- **The claims still open** (list above), for my decision.

### 7. Memory
Update `project-question-banks.md` in the Claude memory folder. Add one memory for the exam-rules,
checker and claims work. Don't duplicate what the repo already records.
