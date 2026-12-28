export default `
-- Shared request pacing per AI provider: one row per provider holding the next free request slot
-- (epoch milliseconds on the database clock). Every server instance takes its slot in one statement,
-- so a provider's per-minute allowance holds across serverless instances. See src/lib/ai-pacing.server.ts.
create table if not exists ai_provider_pacing (
  provider     text primary key,
  next_free_ms double precision not null default 0
);

-- Row-level security with no policies blocks direct Supabase Data API access (matches 010_rls.ts).
alter table public.ai_provider_pacing enable row level security;

-- Revoke direct PostgREST privileges when Supabase roles exist (safe no-op on PGlite).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all privileges on table public.ai_provider_pacing from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all privileges on table public.ai_provider_pacing from authenticated';
  end if;
end $$;
`;
