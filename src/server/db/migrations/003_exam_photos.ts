export default `
alter table exams add column if not exists extra_file_ids uuid[] not null default '{}'::uuid[];
alter table exams add column if not exists answer_extra_file_ids uuid[] not null default '{}'::uuid[];
`;
