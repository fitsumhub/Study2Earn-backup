-- AI Study queued job retry worker via Supabase pg_cron + pg_net + Vault.
-- DO NOT run this against production automatically — run manually in the Supabase SQL Editor
-- after confirming CRON_SECRET in Vercel matches the secret stored in Supabase Vault.
--
-- 1. Create the two secrets in Supabase Vault (replace placeholder values; never commit real secrets):
--
--   select vault.create_secret('https://study2earn.vercel.app', 'app_base_url', 'Production Study2Earn base URL');
--   select vault.create_secret('<YOUR_RANDOM_32_CHAR_CRON_SECRET>', 'cron_secret', 'Shared Bearer secret for /api/cron/ai-study-jobs');
--
-- 2. Enable extensions (idempotent):

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- 3. Remove any older version of this schedule so re-running this script stays idempotent:

do $$
begin
  if exists (select 1 from cron.job where jobname = 'study2earn-ai-study-jobs') then
    perform cron.unschedule('study2earn-ai-study-jobs');
  end if;
end
$$;

-- 4. Call POST /api/cron/ai-study-jobs every 2 minutes, reading CRON_SECRET from Vault at runtime.
--    timeout_milliseconds := 290000 aligns with Vercel maxDuration = 300s (RUN_LIMIT_MS = 270s).

select cron.schedule(
  'study2earn-ai-study-jobs',
  '*/2 * * * *',
  $$
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets where name = 'app_base_url' limit 1), '/') || '/api/cron/ai-study-jobs',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
  $$
);

-- Verification queries (run manually after scheduling):
--   select jobid, jobname, schedule, active from cron.job where jobname = 'study2earn-ai-study-jobs';
--   select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'study2earn-ai-study-jobs') order by start_time desc limit 10;
--   select id, status_code, error_msg, created from net._http_response order by created desc limit 10;
