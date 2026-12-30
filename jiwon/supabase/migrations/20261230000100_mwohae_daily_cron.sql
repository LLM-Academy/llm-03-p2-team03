-- 매일 분석 일정: 한국 시간 06:00, 07:00 (UTC 21:00, 22:00)에 분석 함수(daily-insights)를 부른다.
-- 함수는 그날 결과가 이미 있으면 다시 계산하지 않으므로, 07시는 06시가 실패했을 때만 일한다.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule('mwohae-daily-06', '0 21 * * *', $$
  select net.http_post(
    url := 'https://qsshyqmunluxlmvmprtu.supabase.co/functions/v1/daily-insights',
    headers := '{"content-type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);

select cron.schedule('mwohae-daily-07', '0 22 * * *', $$
  select net.http_post(
    url := 'https://qsshyqmunluxlmvmprtu.supabase.co/functions/v1/daily-insights',
    headers := '{"content-type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
