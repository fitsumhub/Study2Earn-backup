export default `
-- A writer's proposed change to an article that is already live. The article itself is untouched
-- until an editor approves, so readers keep seeing the approved version.
create table if not exists article_edits (
  article_id uuid primary key references articles(id) on delete cascade,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'rejected')),
  reason text,
  submitted_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);
`;
