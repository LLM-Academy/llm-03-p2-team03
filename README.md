# 뭐해먹장

부전시장 근처 자취생이 장 보기 전과 장 보는 중에 예산에 맞는 여러 끼를 정하고, 배달보다 얼마나 아꼈는지 볼 수 있게 돕는 시제품입니다.

`[가설]`은 추측, `[확인 필요]`는 확인하지 못한 것입니다. 가격과 열량에는 추정값과 예시 데이터가 섞여 있고, 레시피는 검수 전입니다.

팀 공통 규칙은 [AGENTS.md](AGENTS.md)를 먼저 읽습니다.

## 써 보기

- 인터넷 주소: https://llm-03-p2-team03-mvp.vercel.app/mobile/ (`main`에 push하면 자동으로 반영됩니다. push 전에 시험합니다)
- 윈도우: `yujin/mvp/뭐해먹장-열기.bat`을 두 번 클릭합니다.
- 직접 켜기: `yujin/mvp`에서 `python -m http.server 8000`을 실행하고 `http://localhost:8000/mobile/`을 엽니다.

## 문서

| 문서 | 내용 |
|---|---|
| [한 장 기획서](yujin/brand/one-page.md) | 누구를 위해 무엇을 만드는지 |
| [MVP 범위](yujin/mvp/mvp-scope.md) | 지금 만든 것과 뺀 것 |
| [명세](yujin/spec/spec.md) | 화면과 동작 |
| [레시피 데이터](yujin/research/2026-12-28-recipe-data.md) | 레시피와 가격을 모은 방법 |
| [자동 점검 기록](yujin/test/auto-check.md) | 계산 시험 결과 |
| [팀 조사 노트](research/) | 함께 쓰는 조사 노트 |
| [팀 공용 AI 스킬](.claude/skills/) | 조사 노트 작성, 분석 점검 |

## 시장 조사

부전시장 현장조사는 [필드워크 계획](yujin/fieldwork-plan.md)과 [조사표](yujin/data/market_survey.csv)를, 후기 수집은 [수집 기준](yujin/collection-rules.md)을 씁니다.

## 자료 다시 받기

앱을 켜는 데는 필요 없습니다. 키는 맨 위 `.env`에 넣습니다(`.env.example` 참고, `.env`는 올리지 않습니다). 레시피를 받으려면 `MAFRA_KEY`와 `FOODSAFETY_KEY`, 가격을 받으려면 `DATA_GO_KR_KEY`가 필요합니다.

```
python scripts/fetch_recipes.py                   # 공공데이터 레시피
python scripts/fetch_kamis_busan.py 2026-12-24    # KAMIS 부산 소매가 (키 필요 없음)
python scripts/fetch_extra_prices.py              # 그 표에 없는 재료 값
```

## 예전 자료

부산 카페 개업·폐업 조사는 2026-12-29에 지웠습니다. `archive/cafe-research-2026-12-29` 태그에 남아 있습니다.
