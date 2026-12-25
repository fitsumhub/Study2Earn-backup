/**
 * 025 — Which engine wrote each generation job, per chapter. Older rows stay empty; the admin
 * screens work it out from their stored results instead.
 */
export default `
alter table ai_study_jobs add column if not exists generation_json jsonb;
`;
