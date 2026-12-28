export default `
-- Additive table for admin-authored MoE Exit Exam degree programs stored as unpublished drafts.
-- Keeps Wave 1 built-in examCourses untouched; student routes only expose published programs.
create table if not exists exit_exam_programs (
  id                 text primary key,
  code               text not null unique,
  degree             text not null default 'BSc',
  name               text not null,
  category           text not null,
  track              text not null default 'Natural Science'
                       check (track in ('Natural Science', 'Social Science', 'Common')),
  duration_minutes   integer not null default 45
                       check (duration_minutes between 5 and 300),
  questions_per_exam integer not null default 20
                       check (questions_per_exam between 1 and 200),
  core_areas         jsonb not null default '[]'::jsonb,
  cover_url          text,
  catalog_code       text,
  status             text not null default 'draft'
                       check (status in ('draft', 'published', 'archived')),
  created_by         uuid references users(id) on delete set null,
  updated_by         uuid references users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  published_at       timestamptz
);

create index if not exists idx_exit_exam_programs_status on exit_exam_programs (status);
create index if not exists idx_exit_exam_programs_category on exit_exam_programs (category);

-- Row-level security with no policies blocks direct Supabase Data API access (matches 010_rls.ts).
alter table public.exit_exam_programs enable row level security;

-- Revoke direct PostgREST privileges when Supabase roles exist (safe no-op on PGlite).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all privileges on table public.exit_exam_programs from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all privileges on table public.exit_exam_programs from authenticated';
  end if;
end $$;
`;
