/**
 * 019 — Add owner-level `superadmin` role to `users.role` and `role_requests.role_before`.
 * `superadmin` is deliberately excluded from `role_requests.requested_role` so nobody can
 * submit a public request to become superadmin.
 */
export default `
do $$
declare
  c record;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'public.users'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.users drop constraint if exists %I', c.conname);
  end loop;

  for c in
    select conname
      from pg_constraint
     where conrelid = 'public.role_requests'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%role_before%'
  loop
    execute format('alter table public.role_requests drop constraint if exists %I', c.conname);
  end loop;
end $$;

alter table public.users
  add constraint users_role_check
  check (role in ('superadmin','admin','editor','payment_manager','author','contributor','student'));

alter table public.role_requests
  add constraint role_requests_role_before_check
  check (role_before in ('superadmin','admin','editor','payment_manager','author','contributor','student'));
`;
