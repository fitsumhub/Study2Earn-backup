# Model exams

**Intent:** make choosing an exam easy (level, then category) and add full-length practice exams per category.

**Decided by the owner**
- Model exams are mixed automatically from the existing question banks (not uploaded one by one).
- No XP.
- Admin controls them.

**Design**
- Seven categories: Natural Science, Social Science, Common (freshman); Computing, Business, Law, Health (exit).
- Defaults: freshman 50 questions / 60 min, exit 100 / 120. Pass mark unchanged (60%).
- Admin: show/hide all, show/hide each category, questions and minutes per category. Saved with "Save changes"
  (published slice `model-exams`); `academics.manage` may publish it. The server applies it.
- An attempt is a normal `mock_exam_attempts` row with `course_id = 'model'`, `chapter_id = <category>`. No migration.
- Questions: hand-written banks only, spread evenly over the category's courses.
- Never pays XP and does not count toward certificates or chapter progress.

**Approaches:** automatic mix (chosen: works at once, differs each time, matches no official paper) or admin-uploaded
papers (full control, empty until written).
