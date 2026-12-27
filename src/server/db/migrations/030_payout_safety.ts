export default `
-- Payout safety: mark admin-granted XP as non-withdrawable by default, and flag test accounts so
-- they never appear on the student leaderboard.
alter table xp_ledger
  add column if not exists is_withdrawable boolean not null default true;

update xp_ledger
   set is_withdrawable = false
 where reason = 'admin_adjust' and is_withdrawable = true;

alter table users
  add column if not exists is_test boolean not null default false;

create index if not exists withdrawals_budget_idx
  on withdrawals (status, requested_at desc);
`;
