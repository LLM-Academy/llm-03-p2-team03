# 요리 그림 나눠 만들기 (Gemini)

뭐해먹장 메뉴 252개의 요리 그림을 Gemini 앱(gemini.google.com)으로 만든다. API는 선불 충전이 필요해서 쓰지 않는다.
2026-12-29 기준 11개(R01~R11)는 만들었고, 남은 241개를 셋이 나눈다.

| 몫 | 파일 | 메뉴 | 개수 |
|---|---|---|---|
| 1번 (팀장 컴퓨터, 자동) | `part1.html` | R12 ~ R92 | 81 |
| 2번 | `part2.html` | R93 ~ R173 | 81 |
| 3번 | `part3.html` | R174 ~ E21 (디저트 S, 야식 N, 간편식 E 포함) | 79 |

정확한 메뉴 목록은 `parts.json`.

## 하는 법

1. 자기 몫 `partN.html`을 브라우저로 연다 (파일을 더블클릭).
2. 레퍼런스 3장(`ref3.jpg`, `ref5.jpg`, `ref1.png`)을 팀장에게 받는다. **남의 게임 화면이라 깃에 올리지 않는다** (AGENTS.md 규칙 3).
3. 메뉴마다: Gemini **새 채팅** → 레퍼런스 3장을 ref3 → ref5 → ref1 순서로 첨부 → [복사] 붙여넣기 → 보내기 → **다운로드**.
4. **위에서부터 순서대로**, 메뉴당 **1장만** 내려받는다. 다시 만들어도 되지만 내려받는 건 마음에 드는 1장. 못 만든 메뉴가 있으면 ID를 적어 둔다.
5. 다 했으면 내려받은 `Gemini_Generated_Image_*.png`를 **이름 그대로** 압축해 팀장에게 보낸다.

## 한도

- 한 계정으로 몇 시간에 20장 남짓만 된다 (2026-12-29 관찰: 14장 → 30분 대기, 8장 → 약 5시간 대기). [가설] 정확한 한도는 계정·요금제마다 다를 수 있다.
- "한도에 도달함 · 오후 ○시에 초기화" 문구가 뜨면 그 시각 이후에 이어서 하면 된다.
- 한도를 피하려고 계정을 여러 개 만들어 돌리지 않는다 (이용 규정 문제).

## 받은 그림 넣기 (팀장)

```
python scripts/gemini_manual.py import --part 2 --from <압축 푼 폴더>          # 미리보기: 어떤 파일이 어느 메뉴로 가는지
python scripts/gemini_manual.py import --part 2 --from <압축 푼 폴더> --yes    # 실제로 넣기
```

내려받은 시간 순서대로 그 몫의 메뉴에 붙이고, 아래 14%를 잘라 오른쪽 아래 Gemini 별 표시를 없앤 뒤 `yujin/mvp/mobile/photos/ai/`에 넣는다. 앱에는 "AI 그림"으로 표시한다 (AGENTS.md 규칙 4).

## 프롬프트

- 원문: `scripts/image_prompt.txt` (2026-12-29 확정: 도트 강하게, 재료가 섞인 집밥 모습, 적힌 재료만)
- `{DISH_DESCRIPTION}`(메뉴 이름+재료)과 `{VESSEL_DESCRIPTION}`(그릇)은 `scripts/gen_recipe_images.py`가 채운다.
- 프롬프트나 메뉴가 바뀌면 다시 만든다: `python scripts/gemini_manual.py pack --people 3 --done <만든 ID들>`
