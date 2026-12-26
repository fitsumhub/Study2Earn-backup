/** Counters for the limits that must hold across every copy of the server (ratelimit.server.ts). */
export default `
create table if not exists rate_limits (
  key text primary key,
  hits integer not null,
  resets_at timestamptz not null
);
alter table rate_limits enable row level security;
`;
