-- READ-ONLY (SELECT only). Counts draft attempts, XP paid on chapters that are not live, and the
-- students affected. Changes nothing. Run on production only with the owner's approval.
--
-- "Live" = published and not archived in the admin.exams publish row. No row = the 12 default chapters
-- (emerging-tech ch-1..ch-6, general-physics ch-1..ch-6), as in exam-access.ts.
-- draft attempt = xp_eligible is false (set at start on a draft; migration 032). Model papers are excluded.
-- exam_pass rows that were paid by a chapter which was live when it paid stay in the ledger if the
-- chapter is unpublished later: XP already earned is never taken back. Read the non-live counts with that in mind.
with recorded as (
  select value->>'json' as json from published_state where key = 'admin.exams'
),
live as (
  select e->>'courseId' || ':' || (e->>'chapterId') as k
    from recorded r, jsonb_array_elements(r.json::jsonb) e
   where coalesce((e->>'published')::boolean, false) and not coalesce((e->>'archived')::boolean, false)
  union
  select 'emerging-tech:ch-' || n from generate_series(1, 6) n where not exists (select 1 from recorded)
  union
  select 'general-physics:ch-' || n from generate_series(1, 6) n where not exists (select 1 from recorded)
),
att as (
  select a.user_id, a.course_id || ':' || a.chapter_id as k, a.xp_eligible
    from mock_exam_attempts a
   where a.course_id <> 'model'
),
paid as (
  select x.user_id, x.reference_id as k, x.amount
    from xp_ledger x
   where x.reason = 'exam_pass'
),
draft as (select * from att where xp_eligible is false),
paid_off_live as (select * from paid where k not in (select k from live)),
paid_no_eligible as (
  select p.* from paid p
   where not exists (
     select 1 from att a
      where a.user_id = p.user_id and a.k = p.k and a.xp_eligible is not false
   )
)
select
  (select count(*) from live) as live_chapters,
  (select count(*) from draft) as draft_attempts,
  (select count(distinct user_id) from draft) as students_with_draft_attempts,
  (select count(*) from att where k not in (select k from live)) as attempts_on_non_live_chapters,
  (select count(*) from paid_off_live) as exam_pass_rows_on_non_live_chapters,
  (select coalesce(sum(amount), 0) from paid_off_live) as xp_paid_on_non_live_chapters,
  (select count(*) from paid_no_eligible) as exam_pass_rows_without_eligible_attempt,
  (select coalesce(sum(amount), 0) from paid_no_eligible) as xp_without_eligible_attempt,
  (select count(distinct user_id) from paid_no_eligible) as students_without_eligible_attempt;
