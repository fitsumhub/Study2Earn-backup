export default `
-- Per-user JSON state persisted in Postgres instead of browser localStorage:
-- in-progress AI Study quiz / A+ exam attempts, study coach activity/goal/exam dates,
-- Smart Notes mastery/highlights/reader prefs, and exam mistake resolution markers.
create table if not exists user_state (
  user_id    uuid not null references users(id) on delete cascade,
  state_key  text not null,
  value_json jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, state_key)
);
create index if not exists user_state_user_idx on user_state (user_id);

-- Row-level security with no policies blocks direct Supabase Data API access (matches 010_rls.ts).
alter table public.user_state enable row level security;

-- Revoke direct PostgREST privileges when Supabase roles exist (safe no-op on PGlite).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all privileges on table public.user_state from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all privileges on table public.user_state from authenticated';
  end if;
end $$;
`;
