export default `
-- Additive leaderboard enhancements:
-- 1) Track optional idempotent bonus XP granted alongside frozen season prize awards.
-- 2) Prevent accidental duplicate snapshots with the same (period, label).
-- 3) Index prize awards by user_id for quick student lookups.
-- 4) Allow targeted 'user_ids' broadcasts (reusing broadcast_notifications for Top Scholars announcements).
alter table leaderboard_prize_awards
  add column if not exists xp_bonus integer not null default 0;

alter table leaderboard_prize_awards
  add column if not exists xp_bonus_granted_at timestamptz;

create unique index if not exists leaderboard_snapshots_period_label_uidx
  on leaderboard_snapshots (period, lower(trim(label)));

create index if not exists leaderboard_prize_awards_user_idx
  on leaderboard_prize_awards (user_id)
  where user_id is not null;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'broadcast_notifications') then
    alter table broadcast_notifications drop constraint if exists broadcast_notifications_audience_check;
    alter table broadcast_notifications
      add constraint broadcast_notifications_audience_check
      check (audience in ('all', 'students', 'staff', 'role', 'university', 'user_ids'));
  end if;
end $$;
`;
