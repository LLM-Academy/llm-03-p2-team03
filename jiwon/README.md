# 뭐해먹장 이용 통계 에이전트 (jiwon)

뭐해먹장 앱(https://mwohae-meokjang.vercel.app)의 익명 이용 기록을 모아 하루에 한 번 분석하고, 첫 화면에 띄울 문장을 만듭니다.

**상태 (2026-12-30): 내 컴퓨터에서 예시 데이터로만 시험했고, 아직 배포하지 않았습니다.** 앱(`yujin/mvp`)도 아직 고치지 않았습니다.

## 하는 일

| 문장 | 계산 | 기간 |
|---|---|---|
| "어제 하루 21명이 식단을 짰어요. 두부 양파 덮밥이 14명에게 골라졌어요!" | 어제(한국 시간) 식단을 짠 기기 수와 가장 많이 고른 메뉴 | 어제 |
| "요즘 좋아요가 많은 메뉴는 …이에요." | 즐겨찾기를 켜 둔 기기 수. 껐으면 빼고 셈 | 최근 7일 |
| "냉장고에 가장 많이 있는 재료는 달걀이에요." | 사람마다 최근 식단 하나의 집에 있는 재료 | 최근 7일 |
| "20대 여성은 한 끼 예산을 보통 5,100원으로 잡아요." | 한 끼 예산 = 장보기 예산 ÷ 끼니 수 ÷ 인원, 사람마다 최근 값 하나의 평균(추정) | 최근 30일 |

위 예시는 `dev/demo.mjs`가 만든 **가짜 데이터** 결과입니다.

- 처음 받은 문구 예시 "어제 하루 동안 얼마나 팔렸어요"는 앱에서 파는 것이 없어서 "식단을 짰어요 / 골라졌어요"로 바꿨습니다.
- 숫자는 코드(`lib/stats.js`)가 셉니다. AI는 말투만 다듬고, AI 문장에 원래 없던 숫자가 있으면 버립니다(`lib/messages.js`).
- 연령·성별 묶음은 5명 미만이면 숨기고, 순위는 2명 이상 고른 것만 보입니다.

## 받는 것과 받지 않는 것

- **받음:** 기기 무작위 번호, 연령대, 성별(둘 다 "답하지 않음" 가능), 한 끼 예산, 고른 메뉴 id, 집에 있는 재료 id, 즐겨찾기 켬·끔
- **받지 않음:** 알레르기, 못 먹는 것, 이름, 연락처, 위치, IP
- **보관과 동의:** 사용자가 "익명 통계에 보태기"를 켰을 때만 보냅니다(기본은 꺼짐). 기록은 31일이 지나면 지웁니다.
- **막는 장치:** 메뉴·재료 이름 사전에 없는 id는 통계에서 버리고, 한 기기는 하루 30건까지만 받습니다.
- **남은 약점:** 기기 번호를 바꿔 가며 가짜 기록을 보내는 것은 막지 못합니다 `[가설: 시제품 규모에서는 문제 작음]`.

## 무료로 쓰는 것

| 무엇 | 쓰는 곳 | 비용 |
|---|---|---|
| Neon Postgres (Vercel Marketplace) | 기록 저장 | 무료 요금제 `[확인 필요: 연결할 때 요금제 화면에서 Free 선택]` |
| Vercel Schedules | 매일 06:00(한국 시간) 분석 | Hobby 무료. 실행 시각이 최대 15분 늦을 수 있음 |
| Vercel Functions | `/api/events`, `/api/insights` | Hobby 무료 한도 안 |
| AI 문장 다듬기 | 선택 | **기본은 꺼짐.** 정해 둔 문장만 씀. 켜려면 `MWOHAE_AI_MODEL`. AI Gateway 무료 크레딧 범위 `[확인 필요: 켜기 전 현재 무료 한도]` |

## 파일

| 파일 | 하는 일 |
|---|---|
| `lib/rules.js` | 받는 값 검사, 기준값(5명, 2명, 하루 30건) |
| `lib/stats.js` | 숫자 세기 |
| `lib/messages.js` | 문장 쓰기 (정해 둔 문장 + AI 선택) |
| `lib/daily.js` | 하루 한 번: 읽기 → 세기 → 쓰기 → 저장 → 31일 지난 기록 지우기 |
| `lib/store.js` | 저장소 (배포: Neon, 시험: SQLite 파일) |
| `lib/catalog.js` | 메뉴·재료 이름 사전 (앱의 `assets/sample.json`, `mobile/extra.json`) |
| `api/events.js` | `POST /api/events`: 앱이 보내는 기록 받기 |
| `api/insights.js` | `GET /api/insights`: 첫 화면 문장 주기 |
| `api/daily-insights.js` | 매일 분석 (비공개 함수, 인터넷 주소 없음) |
| `client/mwohae-stats.js` | 앱에 붙일 브라우저 코드 |
| `vercel.part.json` | 앱 `vercel.json`에 더할 일정 설정 |

## 시험

```
node --test test/stats.test.mjs   # 자동 시험 7개
node dev/demo.mjs                 # 예시 데이터로 한 번 돌려 보기 (인터넷·돈 안 씀)
```

## 배포할 때 할 일 (승인 받은 뒤)

같은 Vercel 프로젝트(`yujin/mvp`에서 올리는 것)에 붙입니다.

1. `api/`, `lib/`, `package.json`을 `yujin/mvp/`로 복사하고, `vercel.part.json` 내용을 `yujin/mvp/vercel.json`에 합칩니다.
2. Vercel 대시보드 → Storage → Neon (Free)을 프로젝트에 연결합니다. 그러면 `DATABASE_URL`이 저절로 들어갑니다.
3. 앱을 고칩니다.
   - `client/mwohae-stats.js`를 `mobile/`에 복사하고, `index.html`에서 `app.js`보다 먼저 읽게 합니다.
   - 질문에 "연령대·성별"과 "익명 통계에 보태기"를 하나 더합니다. 답하지 않아도 넘어갈 수 있게 합니다.
   - `build()` 끝에서 `MwohaeStats.plan(S.budget / mealCount() / people(), result.menu.map(r => r.recipe_id), S.have)`를 부릅니다.
   - `heart()`에서 `MwohaeStats.fav(r.recipe_id, favs.includes(r.recipe_id))`를 부릅니다.
   - 첫 화면에 `MwohaeStats.insights()` 카드를 띄웁니다. 예산 문장은 내 연령·성별 묶음 것만 보이고, 문장마다 `basis`를 작게 적습니다.
4. `뭐해먹장-올리기.bat`으로 시험 통과 후 배포하고, `vercel schedules invoke daily-insights`로 한 번 돌려 봅니다.
