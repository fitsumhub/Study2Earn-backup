export default `
-- Immutable leaderboard season snapshots and winner prize fulfillment tracking.
create table if not exists leaderboard_snapshots (
  id               uuid primary key default gen_random_uuid(),
  period           text not null check (period in ('weekly', 'monthly', 'yearly')),
  label            text not null,
  period_start     timestamptz not null,
  period_end       timestamptz not null,
  config_snapshot  jsonb not null default '{}'::jsonb,
  top_students     jsonb not null default '[]'::jsonb,
  top_universities jsonb not null default '[]'::jsonb,
  total_ranked     integer not null default 0,
  created_by       uuid references users(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists leaderboard_snapshots_period_idx
  on leaderboard_snapshots (period, created_at desc);

create table if not exists leaderboard_prize_awards (
  id          uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references leaderboard_snapshots(id) on delete cascade,
  user_id     uuid references users(id) on delete set null,
  rank        integer not null check (rank >= 1),
  user_name   text not null,
  university  text not null default '',
  xp          integer not null default 0,
  prize_label text not null default '',
  prize_title text not null default '',
  status      text not null default 'pending'
                check (status in ('pending', 'contacted', 'fulfilled', 'forfeited')),
  reference   text not null default '',
  notes       text not null default '',
  updated_by  uuid references users(id) on delete set null,
  updated_at  timestamptz not null default now(),
  constraint leaderboard_prize_awards_unique_rank unique (snapshot_id, rank)
);
create index if not exists leaderboard_prize_awards_snapshot_idx
  on leaderboard_prize_awards (snapshot_id, rank);

-- Row-level security with no policies blocks direct Supabase Data API access (matches 010_rls.ts).
alter table public.leaderboard_snapshots enable row level security;
alter table public.leaderboard_prize_awards enable row level security;

-- Revoke direct PostgREST privileges when Supabase roles exist (safe no-op on PGlite).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all privileges on table public.leaderboard_snapshots from anon';
    execute 'revoke all privileges on table public.leaderboard_prize_awards from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all privileges on table public.leaderboard_snapshots from authenticated';
    execute 'revoke all privileges on table public.leaderboard_prize_awards from authenticated';
  end if;
end $$;
`;
