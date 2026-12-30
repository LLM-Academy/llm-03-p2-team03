-- 서버(Edge Function의 service_role)만 표를 읽고 쓰게 한다.
-- 새 Supabase 프로젝트는 새 표를 Data API에 저절로 열지 않아서 직접 준다.
-- 브라우저용 anon, authenticated에는 주지 않는다 (앱은 반드시 함수를 거친다).
grant usage on schema public to service_role;
grant select, insert, update, delete on public.events, public.insights, public.runs to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke all on public.events, public.insights, public.runs from anon, authenticated;
