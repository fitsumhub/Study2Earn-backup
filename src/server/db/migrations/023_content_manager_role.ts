/**
 * 023 — Add the `content_manager` role (Academics & Content Manager) to the role checks on
 * `users` and `role_requests`.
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
       and (pg_get_constraintdef(oid) ilike '%requested_role%'
         or pg_get_constraintdef(oid) ilike '%role_before%')
  loop
    execute format('alter table public.role_requests drop constraint if exists %I', c.conname);
  end loop;
end $$;

alter table public.users
  add constraint users_role_check
  check (role in ('superadmin','admin','editor','content_manager','payment_manager','author','contributor','student'));

alter table public.role_requests
  add constraint role_requests_requested_role_check
  check (requested_role in ('contributor','author','payment_manager','content_manager','editor','admin'));

alter table public.role_requests
  add constraint role_requests_role_before_check
  check (role_before in ('superadmin','admin','editor','content_manager','payment_manager','author','contributor','student'));
`;
