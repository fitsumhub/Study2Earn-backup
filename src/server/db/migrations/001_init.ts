/**
 * 001 — initial schema for the knowledge platform (blog, past-exam archive, accounts, search,
 * moderation, SEO, analytics, audit). Written as a TS string (not a .sql file) so it bundles
 * the same way under Vite, Nitro and the plain-Node test runner.
 */
export default `
-- ═════════════════════════ Accounts ═════════════════════════
create table users (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,                       -- id this person had in the browser-only prototype (STU-8842…)
  email text not null,
  name text not null,
  password_hash text,
  role text not null default 'student' check (role in ('admin','editor','author','contributor','student')),
  status text not null default 'active' check (status in ('active','suspended')),
  university text,
  department text,
  bio text,
  avatar_url text,
  locale text not null default 'en' check (locale in ('en','am')),
  email_verified boolean not null default false,
  premium_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);
create unique index users_email_lower_uq on users (lower(email));
create index users_role_idx on users (role);

create table sessions (
  id text primary key,                         -- sha256 of the cookie token (the token itself is never stored)
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  ip_hash text,
  user_agent text
);
create index sessions_user_idx on sessions (user_id);
create index sessions_expires_idx on sessions (expires_at);

create table login_attempts (
  id bigserial primary key,
  email_hash text not null,
  ip_hash text,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index login_attempts_email_idx on login_attempts (email_hash, created_at desc);
create index login_attempts_ip_idx on login_attempts (ip_hash, created_at desc);

create table password_resets (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index password_resets_user_idx on password_resets (user_id);

-- ═════════════════════════ Files ═════════════════════════
create table files (
  id uuid primary key default gen_random_uuid(),
  storage_key text not null unique,
  original_name text not null,
  mime text not null,
  size_bytes int not null,
  sha256 text not null,
  kind text not null check (kind in ('pdf','image')),
  visibility text not null default 'public' check (visibility in ('public','private')),
  width int,
  height int,
  page_count int,
  text_excerpt text,                           -- first text of a PDF, used for search
  alt text,
  uploaded_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index files_sha_idx on files (sha256);
create index files_uploader_idx on files (uploaded_by, created_at desc);

-- ═════════════════════════ Academic taxonomy ═════════════════════════
create table universities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  name_am text,
  short_name text,
  city text,
  region text,
  website text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table faculties (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  name_am text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table departments (
  id uuid primary key default gen_random_uuid(),
  faculty_id uuid references faculties(id) on delete set null,
  slug text not null unique,
  name text not null,
  name_am text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index departments_faculty_idx on departments (faculty_id);

create table courses (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references departments(id) on delete set null,   -- null = common/freshman course
  slug text not null unique,
  code text,
  name text not null,
  name_am text,
  level text not null default 'freshman' check (level in ('freshman','department','exit')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index courses_code_idx on courses (lower(code));
create index courses_department_idx on courses (department_id);

-- ═════════════════════════ Editorial taxonomy ═════════════════════════
create table categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  name_am text,
  description text,
  description_am text,
  color text not null default 'sky',
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  name_am text,
  created_at timestamptz not null default now()
);

create table authors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references users(id) on delete set null,
  slug text not null unique,
  name text not null,
  name_am text,
  title text,
  bio text,
  bio_am text,
  avatar_url text,
  website text,
  telegram text,
  twitter text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ═════════════════════════ Articles ═════════════════════════
create table articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null default 'article' check (kind in ('article','guide','news','scholarship','sponsored')),
  title text not null,
  title_am text,
  excerpt text not null default '',
  excerpt_am text,
  content_html text not null default '',
  content_html_am text,
  cover_file_id uuid references files(id) on delete set null,
  cover_url text,
  cover_alt text,
  category_id uuid references categories(id) on delete set null,
  author_id uuid references authors(id) on delete set null,
  created_by uuid references users(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','pending','scheduled','published','rejected','archived')),
  publish_at timestamptz,
  published_at timestamptz,
  featured boolean not null default false,
  pinned_rank int,
  reading_minutes int not null default 1,
  word_count int not null default 0,
  sponsor_name text,
  sponsor_url text,
  sponsor_disclosure text,
  scholarship_deadline date,
  scholarship_url text,
  seo_title text,
  seo_description text,
  canonical_url text,
  noindex boolean not null default false,
  reject_reason text,
  view_count int not null default 0,
  comment_count int not null default 0,
  reaction_count int not null default 0,
  bookmark_count int not null default 0,
  revision int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index articles_status_idx on articles (status, published_at desc);
create index articles_scheduled_idx on articles (publish_at) where status = 'scheduled';
create index articles_category_idx on articles (category_id);
create index articles_author_idx on articles (author_id);
create index articles_creator_idx on articles (created_by);
create index articles_featured_idx on articles (featured, pinned_rank) where featured;

create table article_tags (
  article_id uuid not null references articles(id) on delete cascade,
  tag_id uuid not null references tags(id) on delete cascade,
  primary key (article_id, tag_id)
);
create index article_tags_tag_idx on article_tags (tag_id);

create table article_revisions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references articles(id) on delete cascade,
  revision int not null,
  title text not null,
  excerpt text,
  content_html text not null,
  saved_by uuid references users(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  unique (article_id, revision)
);

-- ═════════════════════════ Past exams ═════════════════════════
create table exams (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  university_id uuid references universities(id) on delete set null,
  faculty_id uuid references faculties(id) on delete set null,
  department_id uuid references departments(id) on delete set null,
  course_id uuid references courses(id) on delete set null,
  course_name text not null,
  course_code text,
  year_start int not null,                     -- Gregorian year the academic year starts in (2023 = 2023/24 = 2016 E.C.)
  semester text not null default 'unspecified' check (semester in ('1','2','summer','annual','unspecified')),
  exam_type text not null check (exam_type in ('midterm','final','quiz','exit','model','assignment','answer_sheet','solution')),
  language text not null default 'en' check (language in ('en','am','other')),
  description text,
  file_id uuid references files(id) on delete set null,
  answer_file_id uuid references files(id) on delete set null,
  related_exam_id uuid references exams(id) on delete set null,
  page_count int,
  access_tier text not null default 'free' check (access_tier in ('free','premium')),
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected','archived')),
  reject_reason text,
  verified_by uuid references users(id) on delete set null,
  verified_at timestamptz,
  submitted_by uuid references users(id) on delete set null,
  uploader_name text,
  published_at timestamptz,
  view_count int not null default 0,
  download_count int not null default 0,
  bookmark_count int not null default 0,
  report_count int not null default 0,
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index exams_status_idx on exams (verification_status, year_start desc);
create index exams_university_idx on exams (university_id, verification_status);
create index exams_department_idx on exams (department_id);
create index exams_faculty_idx on exams (faculty_id);
create index exams_course_idx on exams (course_id);
create index exams_code_idx on exams (lower(course_code));
create index exams_submitter_idx on exams (submitted_by, created_at desc);

create table exam_submissions (
  exam_id uuid primary key references exams(id) on delete cascade,
  proposed_university text,
  proposed_faculty text,
  proposed_department text,
  proposed_course text,
  submitter_note text,
  ip_hash text,
  review_note text,
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ═════════════════════════ Student engagement ═════════════════════════
create table bookmarks (
  user_id uuid not null references users(id) on delete cascade,
  entity_type text not null check (entity_type in ('article','exam')),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, entity_type, entity_id)
);
create index bookmarks_user_idx on bookmarks (user_id, created_at desc);

create table reading_history (
  user_id uuid not null references users(id) on delete cascade,
  entity_type text not null check (entity_type in ('article','exam')),
  entity_id uuid not null,
  first_viewed_at timestamptz not null default now(),
  last_viewed_at timestamptz not null default now(),
  view_count int not null default 1,
  progress real not null default 0,
  primary key (user_id, entity_type, entity_id)
);
create index reading_history_user_idx on reading_history (user_id, last_viewed_at desc);

create table downloads (
  id bigserial primary key,
  exam_id uuid not null references exams(id) on delete cascade,
  file_id uuid references files(id) on delete set null,
  user_id uuid references users(id) on delete set null,
  kind text not null default 'paper' check (kind in ('paper','answer')),
  ip_hash text,
  created_at timestamptz not null default now()
);
create index downloads_exam_idx on downloads (exam_id, created_at desc);
create index downloads_user_idx on downloads (user_id, created_at desc);
create index downloads_created_idx on downloads (created_at desc);

create table comments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references articles(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  parent_id uuid references comments(id) on delete cascade,
  body text not null,
  status text not null default 'visible' check (status in ('visible','pending','hidden','spam')),
  like_count int not null default 0,
  ip_hash text,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index comments_article_idx on comments (article_id, created_at);
create index comments_status_idx on comments (status, created_at desc);
create index comments_user_idx on comments (user_id, created_at desc);

create table reactions (
  user_id uuid not null references users(id) on delete cascade,
  entity_type text not null check (entity_type in ('article','comment')),
  entity_id uuid not null,
  kind text not null check (kind in ('like','helpful','insightful')),
  created_at timestamptz not null default now(),
  primary key (user_id, entity_type, entity_id)
);
create index reactions_entity_idx on reactions (entity_type, entity_id);

create table reports (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('article','comment','exam')),
  entity_id uuid not null,
  reporter_id uuid references users(id) on delete set null,
  reason text not null check (reason in ('incorrect','wrong_course','duplicate','copyright','inappropriate','spam','low_quality','other')),
  details text,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  resolved_by uuid references users(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, entity_type, entity_id)
);
create index reports_status_idx on reports (status, created_at desc);
create index reports_entity_idx on reports (entity_type, entity_id);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);
create index notifications_unread_idx on notifications (user_id) where read_at is null;

-- ═════════════════════════ Search ═════════════════════════
create table search_docs (
  entity_type text not null check (entity_type in ('article','exam','course','university','department','category','tag')),
  entity_id uuid not null,
  title text not null,
  subtitle text,
  url text not null,
  body text not null default '',
  keywords text not null default '',
  boost int not null default 0,
  meta jsonb not null default '{}'::jsonb,
  tsv tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(keywords, '') || ' ' || coalesce(subtitle, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(body, '')), 'C')
  ) stored,
  updated_at timestamptz not null default now(),
  primary key (entity_type, entity_id)
);
create index search_docs_tsv_idx on search_docs using gin (tsv);
create index search_docs_type_idx on search_docs (entity_type);

create table search_queries (
  id bigserial primary key,
  user_id uuid references users(id) on delete cascade,
  query text not null,
  result_count int not null default 0,
  created_at timestamptz not null default now()
);
create index search_queries_user_idx on search_queries (user_id, created_at desc);
create index search_queries_created_idx on search_queries (created_at desc);

-- ═════════════════════════ Site configuration ═════════════════════════
create table site_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table seo_pages (
  path text primary key,
  title text,
  description text,
  og_image text,
  noindex boolean not null default false,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table redirects (
  id uuid primary key default gen_random_uuid(),
  from_path text not null unique,
  to_path text not null,
  status_code int not null default 301 check (status_code in (301, 302, 307, 308)),
  is_active boolean not null default true,
  hits int not null default 0,
  last_hit_at timestamptz,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'house' check (kind in ('house','sponsored','adsense')),
  placement text not null check (placement in ('blog_home_top','blog_sidebar','article_inline','article_footer','exams_top','exams_sidebar','exam_detail')),
  title text,
  body text,
  image_url text,
  cta_label text,
  cta_url text,
  sponsor_name text,
  adsense_slot text,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  impressions int not null default 0,
  clicks int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index promotions_placement_idx on promotions (placement, is_active);

-- ═════════════════════════ Audit & analytics ═════════════════════════
create table audit_logs (
  id bigserial primary key,
  actor_id uuid references users(id) on delete set null,
  actor_label text,
  action text not null,
  entity_type text,
  entity_id text,
  summary text,
  metadata jsonb not null default '{}'::jsonb,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index audit_created_idx on audit_logs (created_at desc);
create index audit_entity_idx on audit_logs (entity_type, entity_id);
create index audit_actor_idx on audit_logs (actor_id, created_at desc);

create table page_views (
  id bigserial primary key,
  path text not null,
  entity_type text,
  entity_id uuid,
  session_id text,
  user_id uuid references users(id) on delete set null,
  referrer_host text,
  device text,
  lang text,
  created_at timestamptz not null default now()
);
create index page_views_created_idx on page_views (created_at desc);
create index page_views_entity_idx on page_views (entity_type, entity_id, created_at desc);
create index page_views_path_idx on page_views (path, created_at desc);

-- ═════════════════════════ Optional trigram index (typo-tolerant search) ═════════════════════════
do $$
begin
  create extension if not exists pg_trgm;
exception when others then
  raise notice 'pg_trgm unavailable (%), typo-tolerant search disabled', sqlerrm;
end
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_trgm') then
    create index search_docs_title_trgm_idx on search_docs using gin (lower(title) gin_trgm_ops);
  end if;
end
$$;
`;
