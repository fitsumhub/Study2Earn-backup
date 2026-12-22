export default `
-- What the admin pressed "Save changes" on: one JSON document per section, served to everyone.
create table if not exists published_state (
  key text primary key,
  value jsonb not null,
  revision int not null default 1,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);
-- Files attached to that content (books, covers, ad and reward pictures).
create table if not exists shared_files (
  id uuid primary key,
  storage_key text not null,
  ext text not null,
  mime text not null,
  size_bytes bigint not null,
  uploaded_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
`;
