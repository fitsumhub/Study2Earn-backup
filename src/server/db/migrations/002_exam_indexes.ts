/**
 * 002 — indexes the past-exam archive needs once real volume arrives:
 *   · the premium check and duplicate detection look exams up by the file they use
 *     (every PDF range request goes through the first one),
 *   · "has an answer key" looks for solution entries pointing at a paper.
 */
export default `
create index if not exists exams_file_idx on exams (file_id) where file_id is not null;
create index if not exists exams_answer_file_idx on exams (answer_file_id) where answer_file_id is not null;
create index if not exists exams_related_idx on exams (related_exam_id) where related_exam_id is not null;
create index if not exists exams_published_idx on exams (published_at desc) where verification_status = 'verified' and deleted_at is null;
create index if not exists downloads_dedupe_idx on downloads (exam_id, kind, user_id, created_at desc);
`;
