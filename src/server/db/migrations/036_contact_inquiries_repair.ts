/**
 * 036 — Repairs contact_inquiries on databases where migration 015 was recorded under a different
 * name (version 15 was once "supabase_auth"), so the runner skipped the real 015 and the table never
 * existed. Every statement is idempotent, so this is a no-op where 015 did run. Same DDL as 015.
 * Row-level security is enabled with no policies: PostgREST roles get nothing, and admin access goes
 * through the server (inquiries.server.ts checks promo.manage / users.manage).
 */
export default `
create table if not exists contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique,
  topic text not null check (topic in ('promotion','partnership','support','content','feedback','other')),
  name text not null,
  email text not null,
  phone text,
  organization text,
  subject text not null,
  message text not null,
  budget_etb integer check (budget_etb is null or budget_etb >= 0),
  placement text,
  duration_days integer check (duration_days is null or (duration_days >= 1 and duration_days <= 365)),
  website_url text,
  user_id uuid references users(id) on delete set null,
  status text not null default 'new' check (status in ('new','reviewing','replied','archived')),
  admin_notes text,
  handled_by uuid references users(id) on delete set null,
  handled_at timestamptz,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists contact_inquiries_status_idx on contact_inquiries (status, created_at desc);
create index if not exists contact_inquiries_topic_idx on contact_inquiries (topic, created_at desc);
alter table public.contact_inquiries enable row level security;
`;
