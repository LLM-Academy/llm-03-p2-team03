"""부산진구 일반음식점 인허가 자료를 받아 raw/ 에 저장한다. 사용법은 fetch_cafes.py 와 같다."""
import csv, json, sys, urllib.parse, urllib.request
from collections import Counter
from fetch_cafes import COLUMNS, HERE, fetch, load_key

URL = "https://apis.data.go.kr/1741000/general_restaurants_v2/info_v2"

key = load_key(sys.argv[1] if len(sys.argv) > 1 else HERE / ".env")
q = {"serviceKey": key, "pageNo": 1, "numOfRows": 1, "returnType": "json", "cond[OPN_ATMY_GRP_CD::EQ]": "3290000"}
try:
    with urllib.request.urlopen(URL + "?" + urllib.parse.urlencode(q), timeout=60) as r:
        total = int(json.load(r)["response"]["body"]["totalCount"])
except Exception as e:  # 주소에 키가 들어 있으므로 키는 출력하지 않는다
    sys.exit(f"시험 조회 실패: {type(e).__name__} {getattr(e, 'code', '')}")
print("전체", total, "건, 필요한 호출", -(-total // 100))
if -(-total // 100) > 480:
    sys.exit("하루 호출 한도(500)를 넘을 수 있어 멈춤")
rows = fetch(key, URL)
with open(HERE / "raw" / "busanjin_general_restaurants.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, COLUMNS)
    w.writeheader()
    w.writerows(rows)
dong = [r for r in rows if "전포동" in (r["LOTNO_ADDR"] or "") + (r["ROAD_NM_ADDR"] or "")]
print("전포동", len(dong))
print("업태(전체):", Counter(r["BZSTAT_SE_NM"] for r in dong).most_common())
print("업태(영업중):", Counter(r["BZSTAT_SE_NM"] for r in dong if r["SALS_STTS_NM"] == "영업/정상").most_common())
