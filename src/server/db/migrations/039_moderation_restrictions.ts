export default `
-- Additive temporary & permanent moderation restrictions on users:
-- Null means unrestricted; a timestamp in the future enforces the block live on the server.
alter table users
  add column if not exists withdrawal_frozen_until timestamptz;
alter table users
  add column if not exists exam_banned_until timestamptz;
alter table users
  add column if not exists comment_muted_until timestamptz;
alter table users
  add column if not exists suspended_until timestamptz;
`;
