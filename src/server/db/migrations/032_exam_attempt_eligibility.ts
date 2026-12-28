export default `
-- Whether a mock exam attempt may pay XP, decided when it starts: TRUE when the chapter was live,
-- FALSE when it was a draft (practice only, never pays). NULL means the attempt started before this
-- column existed, so it keeps the payout rules it started under. Nothing is backfilled.
alter table mock_exam_attempts
  add column if not exists xp_eligible boolean;
`;
