# 부산 카페 개업·폐업 조사

부산에서 카페·음식점을 열려는 사람에게 필요한 문제와 데이터를 조사한 저장소입니다. (조사일 2026-12-23)

**아직 조사 단계입니다.** 앱이나 시제품은 없고, 누구를 위해 무엇을 만들지는 `[가설]`입니다.

`[가설]`은 추측, `[확인 필요]`는 확인하지 못한 것입니다.

## 지금까지 알게 된 것

| 내용 | 출처·기준 | 자세히 |
|---|---|---|
| 영업 중인 커피음료점은 2023.9→2026.9에 부산 -6.9%, 전국 -3.3% | [국세청 100대 생활업종](https://www.data.go.kr/data/15061118/fileData.do) | [노트](research/2026-12-23-국세청-커피음료점-부산-전국-비교.md) |
| 2024년 추정 이탈률은 부산 22.3%, 전국 22.3%. 개업률은 부산 20.3%, 전국 22.0% | 위 자료와 [국세통계포털 신규 사업자](https://tasis.nts.go.kr/websquare/websquare.html?w2xPath=/ui/ep/e/a/UTWEPEAA02.xml&sttPblYr=2025&sttsMtaInfrId=20250103I01202521474)로 직접 계산 | [노트](research/2026-12-23-국세청-커피음료점-폐업률-비교.md) |
| 부산 커피숍은 2023년부터 폐업이 개업보다 많음 | [행정안전부 휴게음식점](https://www.data.go.kr/data/15154921/openapi.do) | [노트](research/2026-12-23-개업폐업-카페-분석.md) |

- **추정 이탈률은 공식 폐업률이 아닙니다.** 업종 변경·이전이 섞일 수 있습니다. 다른 자료의 폐업률은 위 노트에 함께 적었습니다.
- **왜 닫는지는 위 자료로 알 수 없습니다.** 모은 사례는 [폐업 이야기](research/2026-12-23-카페-폐업이야기-수집.md) 12건뿐입니다.

## 문서

| 문서 | 내용 |
|---|---|
| [전포 카페상권 접목 검토](2026-12-23-전포카페상권-접목검토.md) | '만 개의 가게' 방식을 전포에 옮길 수 있는지 |
| [카페창업 주제 후보](research/2026-12-23-부산-카페창업-주제후보.md) | 만들 만한 주제 비교 |
| [푸드문제 후보](research/2026-12-23-부산-푸드문제-후보.md) · [타겟별 근거](research/2026-12-23-푸드문제-타겟별-근거.md) | 카페 밖의 후보까지 비교 |
| [개업·폐업 방향 결정](research/2026-12-23-결정-3번-개업폐업.md) | 이 방향을 고른 기록 |
| [일반음식점 분석](research/2026-12-23-개업폐업-일반음식점-분석.md) | 부산 일반음식점 개업·폐업 |
| [API 확인 결과](research/2026-12-23-API-확인결과.md) | 행정처분 자료 확인 |

## 코드 실행

Python 3만 있으면 됩니다(추가 설치 없음). 아래 명령은 저장소 맨 위에서 실행합니다.

### 1. 키 넣기
맨 위에 `.env` 파일을 만듭니다. `.env`는 git에 올라가지 않습니다.

```
DATA_GO_KR_KEY=공공데이터포털에서 받은 키
FOODSAFETY_KEY=식품안전나라에서 받은 키
```

### 2. 원본 자료 받기
원본 자료(`raw/`)는 저장소에 없습니다.

```
python scripts/fetch_license.py rest_cafes_v2 info_v2            # 부산 휴게음식점
python scripts/fetch_license.py general_restaurants_v2 info_v2   # 부산 일반음식점
python scripts/fetch_sanctions.py --all                          # 행정처분
python scripts/fetch_sinmungo.py                                 # 민원 자료
python fetch_cafes.py                                            # 부산진구 휴게음식점
python fetch_general.py                                          # 부산진구 일반음식점
```

- 휴게음식점 API는 키 하나로 **하루 1,000회**까지였습니다(2026-12-23 확인).
- 스크립트 설명의 `project2/…` 경로는 옮기기 전 위치입니다. `project2/`를 빼고 실행합니다.

국세청 자료는 [공공데이터포털](https://www.data.go.kr/data/15061118/fileData.do)의 '주기성 과거 데이터'에서 내려받아 `raw/nts100_연월.csv`로 저장합니다(예: `raw/nts100_202609.csv`). 필요한 연월은 202109, 202209, 202309, 202409, 202509, 202609, 202312, 202412입니다.

### 3. 분석

```
python scripts/analyze_cafe.py                              # 카페 개업·폐업·생존율
python scripts/analyze_license.py general_restaurants_v2    # 일반음식점
python scripts/check_reregister.py                          # 같은 자리 재등록
python scripts/check_closures.py                            # 일괄 폐업 영향
python scripts/check_popups.py                              # 팝업 매장 영향
python scripts/count_sanctions.py                           # 행정처분 분류
python scripts/compare_nts_cafe.py                          # 국세청: 시도별 가게 수
python scripts/nts_cafe_exit_rate.py                        # 국세청: 추정 이탈률
python combine.py                                           # 전포동 카페 범위별 집계
```

`scripts/probe_*.py`는 API가 열리는지 확인하는 코드입니다.
