-- NOT RUN. WRITES to published_state (key admin.exams). Run only with explicit approval, after
-- 02-dry-run-stored-xp.sql, and first on a copy of the database.
-- Sets every stored xpReward above the rule's cap (75 = examPassXp(100)) to 75, bumps the revision, and
-- keeps the original row in published_state_backup_exam_xp_20261228 for 04-rollback-stored-xp.sql.
-- Payouts never read these numbers, so this changes what admins see, not what students are paid.
begin;
create table if not exists published_state_backup_exam_xp_20261228 as
  select * from published_state where key = 'admin.exams';
with cur as (
  select value->>'json' as json from published_state where key = 'admin.exams'
),
fixed as (
  select jsonb_agg(
           case when (e->>'xpReward') ~ '^[0-9]+$' and (e->>'xpReward')::int > 75
                then jsonb_set(e, '{xpReward}', to_jsonb(75))
                else e end
           order by ord) as list
    from cur, jsonb_array_elements(cur.json::jsonb) with ordinality as t(e, ord)
)
update published_state p
   set value = jsonb_build_object('json', (select list from fixed)::text),
       revision = p.revision + 1,
       updated_at = now()
 where p.key = 'admin.exams'
   and exists (select 1 from fixed where list is not null);
commit;
