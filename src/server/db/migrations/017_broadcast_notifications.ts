/**
 * 017 — Admin Broadcast Notification System.
 * Tracks every mass announcement sent from the Admin Console and links fanned-out rows in
 * `notifications` via `broadcast_id` for live read-rate metrics and clean retraction.
 * Row-level security is enabled with no policies so Supabase's public Data API cannot access rows.
 */
export default `
create table if not exists broadcast_notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  link text,
  category text not null default 'announcement' check (category in ('announcement','update','exam','reward','maintenance')),
  audience text not null check (audience in ('all','students','staff','role','university')),
  target_value text,
  recipient_count integer not null default 0 check (recipient_count >= 0),
  sent_by uuid references users(id) on delete set null,
  sent_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists broadcast_notifications_created_idx on broadcast_notifications (created_at desc);
alter table public.broadcast_notifications enable row level security;

alter table notifications add column if not exists broadcast_id uuid references broadcast_notifications(id) on delete cascade;
create index if not exists notifications_broadcast_idx on notifications (broadcast_id) where broadcast_id is not null;
`;
