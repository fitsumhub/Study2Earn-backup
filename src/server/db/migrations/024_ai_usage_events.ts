/**
 * 024 — One row per request sent to an AI provider, so usage survives serverless instances and
 * counts failures. No prompts, answers or keys are stored.
 */
export default `
create table if not exists ai_usage_events (
  id bigserial primary key,
  at timestamptz not null default now(),
  provider text not null,
  model text not null,
  task text not null,
  attempt integer not null default 1,
  ok boolean not null,
  kind text,
  message text,
  ms integer not null default 0,
  in_tokens integer,
  out_tokens integer
);
create index if not exists ai_usage_events_at_idx on ai_usage_events (at desc);
alter table ai_usage_events enable row level security;
`;
