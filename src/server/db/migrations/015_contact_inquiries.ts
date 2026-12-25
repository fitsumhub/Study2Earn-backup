/**
 * 015 — Contact, promotion/advertising, partnership, and support inquiries.
 * Row-level security is enabled with no policies so Supabase's public Data API cannot read or write
 * messages (the Worker connects as the table owner).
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
