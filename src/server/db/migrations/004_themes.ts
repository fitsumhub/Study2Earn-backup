/**
 * 004 — platform themes: customisations and duplicates, seasonal schedules and a change history.
 * The active (default) theme lives in site_settings under "appearance.theme".
 */
export default `
create table theme_custom (
  slug text primary key,
  builtin boolean not null,
  source_slug text,                              -- what a duplicate started from
  name text,
  name_am text,
  description text,
  overrides jsonb not null default '{}'::jsonb,  -- built-in: changed fields only; duplicate: full config
  enabled boolean not null default true,
  created_by uuid references users(id) on delete set null,
  updated_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table theme_schedules (
  id uuid primary key default gen_random_uuid(),
  theme_slug text not null,
  title text not null,
  rule jsonb not null,
  timezone text not null default 'Africa/Addis_Ababa',
  priority int not null default 10,
  enabled boolean not null default true,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index theme_schedules_slug_idx on theme_schedules (theme_slug);

create table theme_events (
  id bigserial primary key,
  theme_slug text not null,
  theme_name text not null,
  kind text not null,
  actor_id uuid references users(id) on delete set null,
  actor_label text not null default '',
  note text not null default '',
  dedupe_key text unique,                        -- stops two servers logging one schedule change twice
  at timestamptz not null default now()
);
create index theme_events_at_idx on theme_events (at desc, id desc);
`;
