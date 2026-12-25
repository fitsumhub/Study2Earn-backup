/**
 * 021 — Central AI Prompt Management, immutable versioning, unified generation configs,
 * persisted sandbox test runs, and real generation quality metrics.
 * Row-level security is enabled on every table so Supabase's public Data API cannot access rows.
 */
export default `
create table if not exists ai_prompts (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  category text not null,
  description text not null default '',
  active_version_id uuid,
  updated_at timestamptz not null default now()
);
alter table public.ai_prompts enable row level security;

create table if not exists ai_prompt_versions (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references ai_prompts(id) on delete cascade,
  version integer not null check (version >= 1),
  content text not null,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  provider text,
  model text,
  temperature real not null default 0.3 check (temperature >= 0 and temperature <= 2),
  max_output_tokens integer not null default 4096 check (max_output_tokens >= 64 and max_output_tokens <= 32768),
  change_note text not null default '',
  last_tested_at timestamptz,
  created_by uuid references users(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  unique (prompt_id, version)
);
create index if not exists ai_prompt_versions_prompt_idx on ai_prompt_versions (prompt_id, version desc);
alter table public.ai_prompt_versions enable row level security;

create table if not exists ai_generation_configs (
  feature text primary key check (feature in ('notes','flashcards','exam','shared')),
  config_json jsonb not null default '{}'::jsonb,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.ai_generation_configs enable row level security;

create table if not exists ai_prompt_test_runs (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid references ai_prompts(id) on delete set null,
  prompt_version_id uuid references ai_prompt_versions(id) on delete set null,
  prompt_slug text not null,
  prompt_version integer,
  provider text not null default '',
  model text not null default '',
  temperature real,
  latency_ms integer not null default 0,
  tokens_in integer not null default 0,
  tokens_out integer not null default 0,
  ok boolean not null default false,
  error_message text,
  validation_json jsonb,
  input_summary text,
  output_preview text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ai_prompt_test_runs_slug_idx on ai_prompt_test_runs (prompt_slug, created_at desc);
alter table public.ai_prompt_test_runs enable row level security;

create table if not exists ai_generation_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete set null,
  feature text not null,
  prompt_slug text not null,
  prompt_version integer not null default 0,
  provider text not null default '',
  model text not null default '',
  ok boolean not null default false,
  latency_ms integer not null default 0,
  tokens_in integer not null default 0,
  tokens_out integer not null default 0,
  items_generated integer not null default 0,
  items_verified integer not null default 0,
  items_flagged integer not null default 0,
  duplicates_removed integer not null default 0,
  regenerated_count integer not null default 0,
  source_chars integer not null default 0,
  error_message text,
  created_at timestamptz not null default now()
);
create index if not exists ai_generation_metrics_created_idx on ai_generation_metrics (created_at desc);
create index if not exists ai_generation_metrics_prompt_idx on ai_generation_metrics (prompt_slug, prompt_version);
alter table public.ai_generation_metrics enable row level security;
`;
