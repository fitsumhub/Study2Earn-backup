export default `
-- 1. How much of each XP row is earned (can be paid out as cash). The rest is promotional.
--    Amounts are never changed, so no balance changes.
alter table xp_ledger add column if not exists withdrawable_amount integer;

-- Replay every account in order. Spending uses promotional XP first. An old payout uses earned XP
-- first; what earned XP could not cover was paid from promotional XP, and is recorded as such.
do $$
declare
  r record;
  who uuid := null;
  promo bigint := 0;
  earned bigint := 0;
  part integer;
begin
  for r in
    select id, user_id, amount, reason, is_withdrawable from xp_ledger
     order by user_id, created_at, (amount < 0), id
  loop
    if who is distinct from r.user_id then
      who := r.user_id; promo := 0; earned := 0;
    end if;
    if r.amount > 0 then
      part := case when r.is_withdrawable then r.amount else 0 end;
    elsif r.reason = 'withdrawal' then
      part := -least(-r.amount, greatest(earned, 0));
    elsif r.reason = 'referral_revoke' then
      part := r.amount;
    else
      part := -greatest(0, -r.amount - greatest(promo, 0));
    end if;
    earned := earned + part;
    promo := promo + (r.amount - part);
    update xp_ledger set withdrawable_amount = part where id = r.id;
  end loop;
end $$;

-- A refund gives back the same kinds of XP that the payout took.
update xp_ledger refund
   set withdrawable_amount = -spent.withdrawable_amount
  from xp_ledger spent
 where refund.reason = 'withdrawal_refund' and spent.reason = 'withdrawal'
   and spent.user_id = refund.user_id and spent.reference_id = refund.reference_id;

-- Rows written without the new column (the previous release, after a rollback) keep the old meaning.
create or replace function xp_ledger_fill_withdrawable() returns trigger language plpgsql as $$
begin
  if new.withdrawable_amount is null then
    new.withdrawable_amount := case when new.is_withdrawable then new.amount else 0 end;
  end if;
  return new;
end $$;
drop trigger if exists xp_ledger_fill_withdrawable on xp_ledger;
create trigger xp_ledger_fill_withdrawable before insert on xp_ledger
  for each row execute function xp_ledger_fill_withdrawable();

alter table xp_ledger alter column withdrawable_amount set not null;
alter table xp_ledger drop constraint if exists xp_ledger_withdrawable_part;
alter table xp_ledger add constraint xp_ledger_withdrawable_part check (
  (amount > 0 and withdrawable_amount between 0 and amount) or
  (amount < 0 and withdrawable_amount between amount and 0)
);

-- 2. Referrals wait until the invited student is real.
alter table referrals add column if not exists status text not null default 'pending';
alter table referrals add column if not exists qualified_at timestamptz;
alter table referrals add column if not exists qualified_by text;
alter table referrals add column if not exists signup_ip_hash text;
update referrals set status = case when counted then 'rewarded' else 'rejected' end
 where status = 'pending' and qualified_at is null;
alter table referrals drop constraint if exists referrals_status_check;
alter table referrals add constraint referrals_status_check
  check (status in ('pending', 'rewarded', 'held', 'rejected'));
create index if not exists referrals_status_idx on referrals (referrer_id, status);

-- 3. Two-step sign-in for staff.
create table if not exists user_mfa (
  user_id uuid primary key references users(id) on delete cascade,
  secret_cipher text not null,
  enabled_at timestamptz,
  last_step bigint not null default 0,
  recovery_hashes text[] not null default '{}',
  failed_count integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.user_mfa enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all privileges on table public.user_mfa from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all privileges on table public.user_mfa from authenticated';
  end if;
end $$;
`;
