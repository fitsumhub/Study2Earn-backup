/**
 * 027 — AI provider settings saved from the admin page. Keys are stored encrypted (AES-256-GCM,
 * AI_KEYS_SECRET); row-level security with no policies closes the table to the Supabase Data API.
 */
export default `
create table if not exists ai_provider_settings (
  provider text primary key,
  key_cipher text,
  key_last4 text,
  base_url text not null default '',
  model text not null default '',
  enabled boolean not null default true,
  rpm integer,
  sort_order integer not null default 0,
  max_attempts integer not null default 3,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table ai_provider_settings enable row level security;
`;
