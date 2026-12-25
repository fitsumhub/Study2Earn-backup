/** Which Google account may sign in as a user. Matches migration 14 on the shared database. */
export default `
alter table users add column if not exists google_sub text;
create unique index if not exists users_google_sub_uq on users (google_sub);
`;
