export default `
alter table exams add column if not exists paper_text text;
alter table exams add column if not exists answer_text text;
alter table exams add column if not exists text_hash text;
create index if not exists exams_text_hash_idx on exams (text_hash) where text_hash is not null;
`;
