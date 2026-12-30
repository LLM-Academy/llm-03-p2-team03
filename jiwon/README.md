# 뭐해먹장 이용 통계 에이전트 (jiwon)

뭐해먹장 앱(https://mwohae-meokjang.vercel.app)의 익명 이용 기록을 모아 하루에 한 번 분석하고, 앱의 "요즘" 탭과 기록 탭 가계부에 보일 결과를 만듭니다.

**상태 (2026-12-30): 서버는 Supabase 프로젝트 `recipe`(서울)에 올라가 있습니다.** 실제 서버로 시험 기록을 보내 네 가지 분석이 모두 나오는 것을 확인했고, 시험 기록은 지웠습니다. 앱이 이 서버로 보내려면 `yujin/mvp`를 한 번 더 배포해야 합니다(아래 "앱 배포").

## 하는 일

| 문장 | 계산 | 기간 |
|---|---|---|
| "어제 하루 21명이 식단을 짰어요. 두부 양파 덮밥이 14명에게 골라졌어요!" | 어제(한국 시간) 식단을 짠 기기 수와 가장 많이 고른 메뉴 | 어제 |
| "요즘 좋아요가 많은 메뉴는 …이에요." | 즐겨찾기를 켜 둔 기기 수. 껐으면 빼고 셈 | 최근 7일 |
| "냉장고에 가장 많이 있는 재료는 달걀이에요." | 사람마다 최근 식단 하나의 집에 있는 재료 | 최근 7일 |
| "20대는 한 끼 예산을 보통 5,100원으로 잡아요." | 한 끼 예산 = 장보기 예산 ÷ 끼니 수 ÷ 인원, 사람마다 최근 값 하나의 평균(추정) | 최근 30일 |

위 예시는 `dev/demo.mjs`가 만든 **가짜 데이터** 결과입니다.

- 처음 받은 문구 예시 "어제 하루 동안 얼마나 팔렸어요"는 앱에서 파는 것이 없어서 "식단을 짰어요 / 골라졌어요"로 바꿨습니다.
- 숫자는 코드(`stats.js`)가 셉니다. Gemini는 말투만 다듬고(합친 통계 문장만 보냄, 사람별 기록은 보내지 않음), AI 문장에 원래 없던 숫자가 있으면 버립니다(`messages.js`).
- 나이대 묶음은 5명 미만이면 숨기고, 순위는 2명 이상 고른 것만 보입니다.

## 서버 (Supabase 프로젝트 `recipe`, ref `qsshyqmunluxlmvmprtu`)

```
앱 ──POST /events──▶  events 표  ◀──읽기── daily-insights (매일 06·07시, pg_cron)
앱 ◀──GET /insights── insights 표 ◀──저장──┘          └──▶ runs 표 (실행 기록)
```

| 함수 (Edge Function) | 주소 | 하는 일 |
|---|---|---|
| `events` | `https://qsshyqmunluxlmvmprtu.supabase.co/functions/v1/events` | 앱이 보낸 익명 기록 받기. 이상한 값은 400, 한 기기 하루 30건 넘으면 429 |
| `insights` | `.../functions/v1/insights` | 앱에 결과 주기. 이틀 넘은 결과는 숨김 |
| `daily-insights` | `.../functions/v1/daily-insights` | 분석 에이전트. **그날 결과가 이미 있으면 다시 계산하지 않음**. 그래서 누가 여러 번 불러도 계산·Gemini는 하루 한 번이고, 06시가 실패하면 07시가 다시 시도함 |

- **로그인 검사(JWT):** 세 함수 모두 앱이 로그인 없이 부르므로 끕니다(`supabase/config.toml`).
- **표 권한:** 표는 RLS를 켜고 서버(service_role)에만 권한을 줍니다. 브라우저 키로 표를 직접 읽으면 401이 나는 것을 확인했습니다.
- **설정값(Secrets):** `GEMINI_API_KEY`, `MWOHAE_APP_URL`(메뉴 이름 사전을 받을 앱 주소)가 들어 있습니다. `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`는 Supabase가 저절로 넣습니다.
- **Gemini 켜기:** 아직 꺼 두었습니다(`MWOHAE_AI` 없음). 키가 Free 등급인지 확인한 뒤 켭니다 `[확인 필요]`.
  ```
  npx supabase@3.8.0 secrets set MWOHAE_AI=gemini --yes
  ```

## 실패했을 때

- **실행 기록:** 성공이든 실패든 매번 `runs` 표에 남고 90일 보관합니다. 실패 까닭과 Gemini가 안 된 까닭(예: `Gemini 429 RESOURCE_EXHAUSTED` = 무료 한도 넘음)이 남습니다. Supabase 대시보드 → Table Editor → `runs`에서 봅니다.
- **함수 로그:** `npx supabase@3.8.0 logs --remote --service functions --since 1h`로 봅니다.
- **오래된 결과:** 결과는 어제 만든 것까지만 앱에 보입니다. 분석이 이틀 넘게 실패하면 "요즘" 탭이 "아직 모인 소식이 없어요"로 바뀝니다.

## 받는 것과 받지 않는 것

- **받음:** 기기 무작위 번호, 나이대(고르지 않아도 됨), 한 끼 예산, 고른 메뉴 id, 집에 있는 재료 id, 즐겨찾기 켬·끔
- **받지 않음:** 알레르기, 성별, 못 먹는 것, 이름, 연락처, 위치, IP
- **동의와 보관:** "익명 통계에 보태기"를 켠 사람만 보냅니다(처음에는 꺼짐). 기록은 31일 지나면 지웁니다.
- **막는 장치:** 메뉴·재료 이름 사전에 없는 id는 통계에서 버립니다.
- **남은 약점:** 기기 번호를 바꿔 가며 가짜 기록을 보내는 것은 막지 못합니다 `[가설: 시제품 규모에서는 문제 작음]`.

## 무료로 쓰는 것

| 무엇 | 쓰는 곳 | 비용 |
|---|---|---|
| Supabase Free | 표 3개, 함수 3개, pg_cron | 무료 요금제. 무료 프로젝트는 일주일쯤 아무도 안 쓰면 멈출 수 있음 `[확인 필요: 지금 멈춤 조건]`. 매일 일정이 돌아서 멈출 일은 적을 것으로 봄 `[가설]` |
| Gemini API (`gemini-flash-lite-latest`) | 문장 말투 다듬기, 하루 최대 1번 | 아직 꺼 둠. 키가 든 Google 프로젝트에 결제가 켜져 있으면 유료 `[확인 필요]` |

## 파일

| 파일 | 하는 일 |
|---|---|
| `supabase/functions/_shared/rules.js` | 받는 값 검사, 기준값(5명, 2명, 하루 30건) |
| `supabase/functions/_shared/stats.js` | 숫자 세기 |
| `supabase/functions/_shared/messages.js`, `gemini.js` | 문장 쓰기 (정해 둔 문장 → Gemini가 다듬기, 숫자가 바뀌면 버림) |
| `supabase/functions/_shared/daily.js` | 하루 한 번: 읽기 → 세기 → 쓰기 → 저장 → 31일 지난 기록 지우기 → 실행 기록 |
| `supabase/functions/_shared/handlers.js` | 세 함수의 처리 (서버와 내 컴퓨터 시험 서버가 같이 씀) |
| `supabase/functions/_shared/store.js` | Supabase 표 읽기·쓰기 |
| `supabase/functions/_shared/catalog.js` | 메뉴·재료 이름 사전 (앱의 `assets/sample.json`, `mobile/extra.json`) |
| `supabase/functions/{events,insights,daily-insights}/index.ts` | 함수 입구 |
| `supabase/migrations/*.sql` | 표, 매일 일정(pg_cron), 권한 |
| 앱 쪽 브라우저 코드 | [`yujin/mvp/mobile/mwohae-stats.js`](../yujin/mvp/mobile/mwohae-stats.js) (앱과 함께 배포되므로 한 곳에만 둠) |
| `dev/` | 내 컴퓨터 시험: `server.mjs`(앱 + /api + 관리 화면), `store-sqlite.mjs`, `seed.mjs`(가짜 사용자 60명), `demo.mjs`, `runs.mjs` |

## 시험

```
node --test test/stats.test.mjs   # 자동 시험 12개
node dev/demo.mjs                 # 예시 데이터로 한 번 돌려 보기 (인터넷·돈 안 씀)
dev\시험해보기.bat                 # 앱 + 시험 서버 + 관리 화면(http://localhost:8787/dev)을 내 컴퓨터에서
```

내 컴퓨터에서 연 앱(localhost, `뭐해먹장-열기.bat`)은 진짜 서버로 보내지 않습니다. 진짜 서버로는 https 인터넷 주소의 앱만 보냅니다.

## 서버를 고쳐 다시 올릴 때

`.env`에 `SUPABASE_ACCESS_TOKEN`(supabase.com → Account → Access Tokens)이 있어야 합니다. `jiwon` 폴더에서 실행합니다.

```
npx supabase@3.8.0 link --project-ref qsshyqmunluxlmvmprtu
npx supabase@3.8.0 db push --remote          # migrations/ 에 새 SQL을 넣었을 때
npx supabase@3.8.0 functions deploy --use-api # 함수 코드를 고쳤을 때
```

## 앱 배포 (유진)

앱의 서버 주소는 `mwohae-stats.js`의 `SERVER`에 들어 있습니다. Vercel 설정이나 환경 변수는 필요 없고, 평소처럼 `yujin/mvp/뭐해먹장-올리기.bat`으로 배포하면 됩니다.
