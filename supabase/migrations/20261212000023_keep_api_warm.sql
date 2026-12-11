-- Keep the Explore API (Render free plan) awake.
--
-- Render's free web services go to sleep after 15 minutes without a request, and the next person
-- to open Explore waits about a minute while it wakes. A ping every 10 minutes keeps it awake at
-- no cost: one always-on free service uses ~744 of the 750 free instance hours Render gives each
-- month (keep it the only free service in the Render workspace).
--
-- Remove this job if the API moves to a paid plan or another host:
--   select cron.unschedule('circle-keep-api-warm');

select cron.unschedule('circle-keep-api-warm')
where exists (select 1 from cron.job where jobname = 'circle-keep-api-warm');

select cron.schedule(
  'circle-keep-api-warm',
  '*/10 * * * *',
  $$ select net.http_get('https://circle-ectg.onrender.com/health', timeout_milliseconds := 30000) $$
);
