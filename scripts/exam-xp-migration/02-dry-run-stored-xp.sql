-- READ-ONLY dry run for 03-migrate-stored-xp.sql. Shows what the migration would change. Changes nothing.
-- The cap is examPassXp(100) = 75 at the time of writing (business-rules.ts). Stored values are display
-- only: payouts use examPassXp(percent) on the server, never the stored number.
with entries as (
  select e->>'courseId' as course, e->>'chapterId' as chapter, e->>'id' as exam_id,
         case when (e->>'xpReward') ~ '^[0-9]+$' then (e->>'xpReward')::int end as stored
    from published_state p, jsonb_array_elements((p.value->>'json')::jsonb) e
   where p.key = 'admin.exams'
)
select count(*) as entries,
       count(*) filter (where stored > 75) as would_change,
       count(*) filter (where stored is null) as unreadable_xp_left_alone
  from entries;
