/**
 * 016 — Role-based access requests: lets registered users apply for contributor, author, editor,
 * or administrator access. Only an existing administrator (`users.manage`) can approve or reject.
 * Row-level security is enabled with no policies so Supabase's public Data API cannot access rows.
 */
export default `
create table if not exists role_requests (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique,
  user_id uuid not null references users(id) on delete cascade,
  requested_role text not null check (requested_role in ('contributor','author','editor','admin')),
  role_before text not null check (role_before in ('admin','editor','author','contributor','student')),
  organization text,
  experience text,
  reason text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reviewer_id uuid references users(id) on delete set null,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists role_requests_one_pending_uq on role_requests (user_id) where status = 'pending';
create index if not exists role_requests_status_idx on role_requests (status, created_at desc);
alter table public.role_requests enable row level security;
`;
