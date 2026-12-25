/** Link public.users to Supabase Auth (auth.users.id) without altering existing primary keys. */
export default `
alter table users add column if not exists supabase_uid uuid;
create unique index if not exists users_supabase_uid_uq
  on users (supabase_uid) where supabase_uid is not null;

-- On Supabase PostgreSQL, allow an authenticated user to read only their own profile row if
-- queried through PostgREST, while keeping all writes and other tables restricted to the server.
do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth' and p.proname = 'uid'
  ) then
    execute 'drop policy if exists users_select_own on public.users';
    execute 'create policy users_select_own on public.users for select to authenticated using (supabase_uid = auth.uid())';
  end if;
end $$;
`;
