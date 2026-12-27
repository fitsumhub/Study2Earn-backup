export default `
-- Security hardening: revoke unneeded default anon/authenticated table & sequence grants in
-- Supabase Postgres (PostgREST). Safe no-op on embedded PGlite where those roles do not exist.
-- Note: Study2Earn's server functions connect as the privileged DB role and enforce RBAC/RLS.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all privileges on all tables in schema public from anon';
    execute 'revoke all privileges on all sequences in schema public from anon';
    execute 'alter default privileges in schema public revoke all on tables from anon';
    execute 'alter default privileges in schema public revoke all on sequences from anon';
  end if;

  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all privileges on all tables in schema public from authenticated';
    execute 'revoke all privileges on all sequences in schema public from authenticated';
    execute 'alter default privileges in schema public revoke all on tables from authenticated';
    execute 'alter default privileges in schema public revoke all on sequences from authenticated';
    -- Never allow authenticated PostgREST callers to read users.password_hash (or google_sub/legacy_id).
    -- Grant only safe self-profile columns under the existing users_select_own RLS policy.
    execute 'grant select (id, email, name, role, status, university, department, bio, avatar_url, locale, email_verified, premium_until, created_at, updated_at, last_login_at, referral_code, supabase_uid) on public.users to authenticated';
  end if;

  -- Explicitly ensure PUBLIC never retains select on password_hash or auth secret tables.
  execute 'revoke select (password_hash) on public.users from public';
end $$;
`;
