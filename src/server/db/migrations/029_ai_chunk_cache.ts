/**
 * 029 — Per-user chunk result cache keyed by (user_id, content_hash + prompt_version + model + task).
 * Strictly isolated per user_id so private uploads are NEVER shared across different accounts.
 * Row-level security with no policies closes the table to the Supabase Data API.
 */
export default `
create table if not exists ai_study_chunk_cache (
  user_id uuid not null references users(id) on delete cascade,
  cache_key text not null,
  task text not null,
  content_hash text not null,
  prompt_version integer not null default 0,
  model text not null default '',
  provider text not null default '',
  payload_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, cache_key)
);
create index if not exists ai_study_chunk_cache_lookup_idx
  on ai_study_chunk_cache (user_id, content_hash, prompt_version, model);
alter table ai_study_chunk_cache enable row level security;
`;
