/** Additive migration: persist private admin referral notes in Postgres (zero localStorage). */
export default `
alter table referrals
  add column if not exists admin_note text;
`;
