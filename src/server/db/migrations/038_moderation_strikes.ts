export default `
-- Additive moderation & anti-cheat persistence:
-- 1) moderation_strikes: warnings, strikes (with optional XP clawback), and suspensions per user.
-- 2) moderation_attempt_reviews: persistent server-side triage marks on withheld mock_exam_attempts.
create table if not exists moderation_strikes (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references users(id) on delete cascade,
  severity          text not null check (severity in ('warning', 'strike', 'suspension')),
  reason            text not null,
  source_attempt_id uuid references mock_exam_attempts(id) on delete set null,
  xp_clawback       integer not null default 0,
  issued_by         uuid references users(id) on delete set null,
  resolved_at       timestamptz,
  resolved_by       uuid references users(id) on delete set null,
  created_at        timestamptz not null default now()
);
create index if not exists moderation_strikes_user_idx
  on moderation_strikes (user_id, created_at desc);
create index if not exists moderation_strikes_open_idx
  on moderation_strikes (created_at desc)
  where resolved_at is null;

create table if not exists moderation_attempt_reviews (
  attempt_id  uuid primary key references mock_exam_attempts(id) on delete cascade,
  status      text not null check (status in ('reviewed', 'dismissed')),
  note        text not null default '',
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz not null default now()
);
create index if not exists moderation_attempt_reviews_status_idx
  on moderation_attempt_reviews (status, reviewed_at desc);

-- Index withdrawals destination identifiers for fast syndicate fraud detection.
create index if not exists withdrawals_account_number_idx
  on withdrawals (account_number)
  where account_number is not null and btrim(account_number) <> '';
create index if not exists withdrawals_binance_uid_idx
  on withdrawals (binance_uid)
  where binance_uid is not null and btrim(binance_uid) <> '';

-- Row-level security with no policies blocks direct Supabase Data API access (matches 010_rls.ts).
alter table public.moderation_strikes enable row level security;
alter table public.moderation_attempt_reviews enable row level security;

-- Revoke direct PostgREST privileges when Supabase roles exist (safe no-op on PGlite).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all privileges on table public.moderation_strikes from anon';
    execute 'revoke all privileges on table public.moderation_attempt_reviews from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all privileges on table public.moderation_strikes from authenticated';
    execute 'revoke all privileges on table public.moderation_attempt_reviews from authenticated';
  end if;
end $$;
`;
