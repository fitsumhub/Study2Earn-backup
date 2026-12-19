/**
 * 006 — Per-user persistence for AI Study: folders, study sets, uploaded documents,
 * 11-stage processing jobs, flashcard SRS progress, quiz attempts, mistakes notebook,
 * notes reading progress, tutor chat sessions, and daily AI usage quotas.
 */
export default `
create table if not exists ai_study_folders (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  name text not null,
  color text not null default '#3B82F6',
  created_at timestamptz not null default now()
);
create index if not exists ai_study_folders_user_idx on ai_study_folders (user_id);

create table if not exists ai_study_sets (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  folder_id text references ai_study_folders(id) on delete set null,
  title text not null,
  subject text not null default 'General',
  course_code text not null default 'GEN 1000',
  description text not null default '',
  is_favorite boolean not null default false,
  is_archived boolean not null default false,
  data_json jsonb not null,
  aplus_notes_json jsonb,
  aplus_exam_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_studied_at timestamptz not null default now()
);
create index if not exists ai_study_sets_user_updated_idx on ai_study_sets (user_id, updated_at desc);

create table if not exists ai_study_documents (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  study_set_id text references ai_study_sets(id) on delete cascade,
  title text not null,
  file_name text not null,
  file_ext text not null,
  mime_type text not null default '',
  size_bytes bigint not null default 0,
  sha256 text not null,
  word_count integer not null default 0,
  unit_count integer not null default 0,
  unit_kind text not null default 'section',
  language text not null default 'en',
  ocr_pages integer not null default 0,
  extracted_text text not null,
  chapters_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ai_study_docs_user_hash_idx on ai_study_documents (user_id, sha256);
create index if not exists ai_study_docs_set_idx on ai_study_documents (study_set_id);

create table if not exists ai_study_jobs (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  study_set_id text references ai_study_sets(id) on delete cascade,
  document_id text references ai_study_documents(id) on delete set null,
  fingerprint text not null,
  file_name text not null,
  file_size bigint not null default 0,
  status text not null default 'running',
  stage text not null default 'upload',
  percent integer not null default 0,
  message text not null default '',
  folder_id text,
  tasks_json jsonb not null default '{}'::jsonb,
  stages_json jsonb not null default '{}'::jsonb,
  info_json jsonb,
  results_json jsonb,
  logs_json jsonb not null default '[]'::jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_study_jobs_user_updated_idx on ai_study_jobs (user_id, updated_at desc);
create index if not exists ai_study_jobs_user_fp_idx on ai_study_jobs (user_id, fingerprint);

create table if not exists ai_study_flashcard_progress (
  user_id uuid not null references users(id) on delete cascade,
  study_set_id text not null references ai_study_sets(id) on delete cascade,
  card_id text not null,
  mastery text not null default 'unfamiliar',
  review_count integer not null default 0,
  starred boolean not null default false,
  srs_due bigint not null default 0,
  srs_interval integer not null default 0,
  srs_ease real not null default 2.5,
  srs_reps integer not null default 0,
  last_reviewed_at timestamptz,
  primary key (user_id, study_set_id, card_id)
);

create table if not exists ai_study_quiz_attempts (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  study_set_id text not null references ai_study_sets(id) on delete cascade,
  mode text not null default 'practice',
  total_questions integer not null default 0,
  correct_count integer not null default 0,
  score_pct integer not null default 0,
  duration_sec integer not null default 0,
  weak_topics_json jsonb not null default '[]'::jsonb,
  wrong_ids_json jsonb not null default '[]'::jsonb,
  details_json jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ai_study_attempts_user_set_idx on ai_study_quiz_attempts (user_id, study_set_id, created_at desc);

create table if not exists ai_study_mistakes (
  user_id uuid not null references users(id) on delete cascade,
  study_set_id text not null references ai_study_sets(id) on delete cascade,
  question_id text not null,
  chapter_title text not null default 'General',
  question_text text not null,
  correct_answer text not null default '',
  user_answer text not null default '',
  explanation text not null default '',
  source_ref text,
  miss_count integer not null default 1,
  resolved boolean not null default false,
  last_missed_at timestamptz not null default now(),
  primary key (user_id, study_set_id, question_id)
);
create index if not exists ai_study_mistakes_user_idx on ai_study_mistakes (user_id, resolved, last_missed_at desc);

create table if not exists ai_study_notes_progress (
  user_id uuid not null references users(id) on delete cascade,
  study_set_id text not null references ai_study_sets(id) on delete cascade,
  active_chapter text not null default '',
  read_chapters_json jsonb not null default '[]'::jsonb,
  bookmarks_json jsonb not null default '[]'::jsonb,
  scroll_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, study_set_id)
);

create table if not exists ai_study_chat_sessions (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  study_set_id text references ai_study_sets(id) on delete cascade,
  title text not null,
  messages_json jsonb not null default '[]'::jsonb,
  active_mode text not null default 'tutor',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_study_chat_user_idx on ai_study_chat_sessions (user_id, updated_at desc);

create table if not exists ai_study_usage_quotas (
  user_id uuid not null references users(id) on delete cascade,
  usage_date date not null,
  ai_calls integer not null default 0,
  tokens_est integer not null default 0,
  uploads_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);
`;
