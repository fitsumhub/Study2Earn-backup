/**
 * 028 — Additive columns for AI Study job retry queue, fallback reason tracking,
 * and study-set snapshot restore. Safe to run before the new application code deploys.
 */
export default `
alter table ai_study_jobs add column if not exists fallback_reason text;
alter table ai_study_jobs add column if not exists retry_count integer not null default 0;
alter table ai_study_jobs add column if not exists next_retry_at timestamptz;
alter table ai_study_jobs add column if not exists locked_at timestamptz;
alter table ai_study_jobs add column if not exists locked_by text;

create index if not exists ai_study_jobs_queue_idx
  on ai_study_jobs (status, next_retry_at, updated_at)
  where status = 'queued';

alter table ai_study_sets add column if not exists previous_snapshot_json jsonb;
`;
