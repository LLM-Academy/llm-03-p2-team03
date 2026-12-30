# 뭐해먹장 이용 통계 에이전트 (jiwon)

뭐해먹장 앱(https://mwohae-meokjang.vercel.app)의 익명 이용 기록을 모아 하루에 한 번 분석하고, 첫 화면에 띄울 문장을 만듭니다.

**상태 (2026-12-30): 내 컴퓨터에서 예시 데이터로만 시험했고, 아직 배포하지 않았습니다.** 앱(`yujin/mvp`)도 아직 고치지 않았습니다.

## 하는 일

| 문장 | 계산 | 기간 |
|---|---|---|
| "어제 하루 21명이 식단을 짰어요. 두부 양파 덮밥이 14명에게 골라졌어요!" | 어제(한국 시간) 식단을 짠 기기 수와 가장 많이 고른 메뉴 | 어제 |
| "요즘 좋아요가 많은 메뉴는 …이에요." | 즐겨찾기를 켜 둔 기기 수. 껐으면 빼고 셈 | 최근 7일 |
| "냉장고에 가장 많이 있는 재료는 달걀이에요." | 사람마다 최근 식단 하나의 집에 있는 재료 | 최근 7일 |
| "20대는 한 끼 예산을 보통 5,100원으로 잡아요." | 한 끼 예산 = 장보기 예산 ÷ 끼니 수 ÷ 인원, 사람마다 최근 값 하나의 평균(추정) | 최근 30일 |

위 예시는 `dev/demo.mjs`가 만든 **가짜 데이터** 결과입니다.

- 처음 받은 문구 예시 "어제 하루 동안 얼마나 팔렸어요"는 앱에서 파는 것이 없어서 "식단을 짰어요 / 골라졌어요"로 바꿨습니다.
- 숫자는 코드(`lib/stats.js`)가 셉니다. Gemini는 말투만 다듬고(합친 통계 문장만 보냄, 사람별 기록은 보내지 않음), AI 문장에 원래 없던 숫자가 있으면 버립니다(`lib/messages.js`).
- 연령대 묶음은 5명 미만이면 숨기고, 순위는 2명 이상 고른 것만 보입니다.

## 실패했을 때

- **다시 하지 않음:** Vercel 일정 실행은 실패해도 다시 하지 않습니다. 다음 날 아침에 다시 돕니다.
- **오래된 문장 숨기기:** 문장은 어제 만든 것까지만 앱에 보입니다. 분석이 이틀 넘게 실패하면 첫 화면 카드가 빈 채로 나가서, 사흘 전 "어제 하루 …" 문장이 보이지 않습니다(`lib/daily.js`의 `forApp`).
- **실행 기록:** 성공이든 실패든 매번 `runs` 표에 남고, 90일 동안 보관합니다. 남는 것은 실패 까닭과 Gemini가 안 된 까닭(예: `Gemini 429 RESOURCE_EXHAUSTED` = 무료 한도 넘음)입니다.
  - Supabase 대시보드 → Table Editor → `runs`에서 보거나, `node dev/runs.mjs`로 봅니다.
  - Vercel 대시보드의 Schedules 실행 기록에도 실패로 보입니다.

## 받는 것과 받지 않는 것

- **받음:** 기기 무작위 번호, 연령대("답하지 않음" 가능), 한 끼 예산, 고른 메뉴 id, 집에 있는 재료 id, 즐겨찾기 켬·끔
- **받지 않음:** 알레르기, 성별, 못 먹는 것, 이름, 연락처, 위치, IP
- **보관과 동의:** 사용자가 "익명 통계에 보태기"를 켰을 때만 보냅니다(기본은 꺼짐). 기록은 31일이 지나면 지웁니다.
- **막는 장치:** 메뉴·재료 이름 사전에 없는 id는 통계에서 버리고, 한 기기는 하루 30건까지만 받습니다.
- **남은 약점:** 기기 번호를 바꿔 가며 가짜 기록을 보내는 것은 막지 못합니다 `[가설: 시제품 규모에서는 문제 작음]`.

## 무료로 쓰는 것

| 무엇 | 쓰는 곳 | 비용 |
|---|---|---|
| Supabase (Postgres) | 기록 저장 | 무료 요금제 `[확인 필요: 프로젝트 만들 때 Free 선택. 무료 프로젝트는 한동안 안 쓰면 멈출 수 있음]` |
| Vercel Schedules | 매일 06:00(한국 시간) 분석 | Hobby 무료. 실행 시각이 최대 15분 늦을 수 있음 |
| Vercel Functions | `/api/events`, `/api/insights` | Hobby 무료 한도 안 |
| Gemini API (`gemini-flash-lite-latest`) | 문장 말투 다듬기, 하루 1번 호출 | 무료 등급 `[확인 필요: 키가 든 Google 프로젝트에 결제가 꺼져 있는지. 결제가 켜져 있으면 유료 요금이 붙음]`. `MWOHAE_AI=gemini`일 때만 부름. 실패하면 정해 둔 문장 |

## 파일

| 파일 | 하는 일 |
|---|---|
| `lib/rules.js` | 받는 값 검사, 기준값(5명, 2명, 하루 30건) |
| `lib/stats.js` | 숫자 세기 |
| `lib/messages.js` | 문장 쓰기 (정해 둔 문장 → Gemini가 다듬기, 숫자 바뀌면 버림) |
| `lib/gemini.js` | Gemini API 호출 |
| `lib/daily.js` | 하루 한 번: 읽기 → 세기 → 쓰기 → 저장 → 31일 지난 기록 지우기 → 실행 기록 남기기. 오래된 문장 숨기기 |
| `lib/store.js` | 저장소 (배포: Supabase, 시험: SQLite 파일) |
| `schema.sql` | Supabase 표 만들기 (SQL Editor에서 한 번 실행) |
| `lib/catalog.js` | 메뉴·재료 이름 사전 (앱의 `assets/sample.json`, `mobile/extra.json`) |
| `api/events.js` | `POST /api/events`: 앱이 보내는 기록 받기 |
| `api/insights.js` | `GET /api/insights`: 첫 화면 문장 주기 |
| `api/daily-insights.js` | 매일 분석 (비공개 함수, 인터넷 주소 없음) |
| 앱 쪽 브라우저 코드 | [`yujin/mvp/mobile/mwohae-stats.js`](../yujin/mvp/mobile/mwohae-stats.js) (앱과 함께 배포되므로 한 곳에만 둠) |
| `vercel.part.json` | 앱 `vercel.json`에 더할 일정 설정 |

## 시험

```
node --test test/stats.test.mjs   # 자동 시험 10개
node dev/demo.mjs                 # 예시 데이터로 한 번 돌려 보기 (인터넷·돈 안 씀)
node dev/runs.mjs                 # 최근 분석 실행 기록 (성공·실패·Gemini 까닭)
```

## 배포할 때 할 일 (승인 받은 뒤)

같은 Vercel 프로젝트(`yujin/mvp`에서 올리는 것)에 붙입니다.

1. `api/`, `lib/`, `package.json`을 `yujin/mvp/`로 복사하고, `vercel.part.json` 내용을 `yujin/mvp/vercel.json`에 합칩니다.
2. Supabase에서 Free 프로젝트를 만들고 SQL Editor에서 `schema.sql`을 실행합니다. Vercel 환경 변수에 `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`(Secret, 서버 전용. 앱 화면 코드에는 절대 넣지 않음), `GEMINI_API_KEY`(Secret)와 `MWOHAE_AI=gemini`를 넣습니다.
3. 앱 고치기: **2026-12-30에 해 둠** (`yujin/mvp/mobile/`)
   - 브라우저 코드 `mwohae-stats.js`는 앱 폴더에만 둡니다(같은 파일을 두 곳에 두지 않는다는 팀 규칙).
   - 나이대 질문(ASK 10)은 처음 한 번만, 예산 바로 앞에서 묻습니다. 고르지 않아도 넘어가고, 보태기는 처음에 꺼져 있습니다.
   - 식단을 짜면(예시로 보기는 빼고) `MwohaeStats.plan`, 하트를 누르면 `MwohaeStats.fav`를 부릅니다.
   - 하단 "요즘" 탭에 어제 소식, 나이대별 한 끼 예산, 좋아요 많은 메뉴, 냉장고 재료 순위가 보이고, 기록 탭 가계부에 또래 비교가 보입니다. 첫 화면에는 넣지 않습니다.
   - 내 컴퓨터에서 직접 써 보려면 `dev/시험해보기.bat`(앱 + /api + 관리 화면 http://localhost:8787/dev).
   - 내 컴퓨터에서 열면(https가 아니거나 localhost) `/api`를 부르지 않습니다.
4. `뭐해먹장-올리기.bat`으로 시험 통과 후 배포하고, `vercel schedules invoke daily-insights`로 한 번 돌려 봅니다.
