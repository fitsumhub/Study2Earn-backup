-- NOT RUN. WRITES to published_state (key admin.exams). Restores the row saved by 03-migrate-stored-xp.sql.
-- The revision moves forward (it does not go back), so clients that cached the migrated row refresh.
begin;
update published_state p
   set value = b.value,
       revision = p.revision + 1,
       updated_by = b.updated_by,
       updated_at = now()
  from published_state_backup_exam_xp_20261228 b
 where p.key = 'admin.exams' and b.key = 'admin.exams';
commit;
