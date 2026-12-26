/** Ordered, append-only. Never edit a migration that has shipped — add a new one. */
export default `
-- Supabase serves every table in "public" through its Data API to anyone holding the publishable
-- key. The app never uses that API: it connects as the tables' owner, which row-level security
-- does not restrict. Switching it on with no policies leaves the API nothing to read or write.
-- A later migration that creates a table must switch it on too (scripts/test-supabase-db.mjs checks).
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
`;
