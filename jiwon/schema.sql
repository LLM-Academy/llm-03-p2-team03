-- 뭐해먹장 통계 표. Supabase 대시보드 → SQL Editor에 붙여 넣고 한 번 실행한다.
-- 알레르기·이름·연락처·위치·IP 칸은 만들지 않는다.

create table if not exists public.events (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  device      text not null,          -- 기기 무작위 번호
  kind        text not null check (kind in ('plan', 'fav', 'unfav')),
  age         text,                   -- 10대 ~ 50대 이상, 답 안 하면 비움
  gender      text,                   -- 여성/남성, 답 안 하면 비움
  meal_budget int,                    -- 한 끼 예산(원)
  recipes     jsonb not null default '[]',
  have        jsonb not null default '[]'
);
create index if not exists events_at on public.events (at);
create index if not exists events_device_at on public.events (device, at);

create table if not exists public.insights (
  day     date primary key,
  made_at timestamptz not null default now(),
  payload jsonb not null
);

-- 분석 실행 기록: 성공·실패, 실패 까닭, Gemini가 안 된 까닭(ai_error). 90일 보관
create table if not exists public.runs (
  id       bigint generated always as identity primary key,
  at       timestamptz not null,
  day      date not null,
  ok       boolean not null,
  source   text,          -- ai / template
  ai_error text,          -- 예: Gemini 429 RESOURCE_EXHAUSTED (무료 한도 넘음)
  error    text,          -- 분석 자체가 실패한 까닭
  count    int            -- 만든 문장 수
);
create index if not exists runs_at on public.runs (at);

-- 보안: 행 수준 보안(RLS)을 켜고 정책은 하나도 만들지 않는다.
-- 그러면 브라우저용 공개 키(anon)로는 읽지도 쓰지도 못하고,
-- Vercel 서버의 service_role 키만 드나든다. 앱은 반드시 /api/events, /api/insights를 거친다.
alter table public.events   enable row level security;
alter table public.insights enable row level security;
alter table public.runs     enable row level security;
