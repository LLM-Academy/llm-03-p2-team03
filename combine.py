"""raw/ 의 휴게·일반음식점 자료를 합쳐 전포동 카페를 범위별로 센다. 먼저 두 fetch 스크립트를 실행한다."""
import csv
from collections import Counter
from datetime import date
from fetch_cafes import HERE, add_years, day


def load(name):
    with open(HERE / "raw" / name, encoding="utf-8-sig") as f:
        return [r for r in csv.DictReader(f) if "전포동" in r["LOTNO_ADDR"] + r["ROAD_NM_ADDR"]]


rest, general = load("busanjin_rest_cafes.csv"), load("busanjin_general_restaurants.csv")
today = date.fromisoformat(max(r["DAT_UPDT_PNT"] for r in rest + general)[:10])
is_named = lambda r: r["NAME_CAFE"] == "Y" or r["BZSTAT_SE_NM"] == "까페"
coffee = [r for r in rest if r["BZSTAT_SE_NM"] == "커피숍"]
rest_more = [r for r in rest if r["BZSTAT_SE_NM"] in ("일반조리판매", "기타 휴게음식점") and is_named(r)]
gen_more = [r for r in general if is_named(r)]

for label, group in [("A 커피숍만", coffee), ("B 추가분(휴게)", rest_more), ("C 추가분(일반)", gen_more),
                     ("합계 A+B+C", coffee + rest_more + gen_more)]:
    op = sum(r["SALS_STTS_NM"] == "영업/정상" for r in group)
    print(f"\n[{label}] 전체 {len(group)} 영업 {op} 폐업 {sum(bool(day(r['CLSBIZ_YMD'])) for r in group)}",
          dict(Counter(r["SALS_STTS_NM"] for r in group)))
    opened = Counter(day(r["LCPMT_YMD"]).year for r in group if day(r["LCPMT_YMD"]))
    closed = Counter(day(r["CLSBIZ_YMD"]).year for r in group if day(r["CLSBIZ_YMD"]))
    print("개업/폐업", {y: (opened[y], closed[y]) for y in range(2019, today.year + 1)})
    for y in range(2017, today.year):
        cells = []
        for n in (1, 3):
            g = [r for r in group if (o := day(r["LCPMT_YMD"])) and o.year == y and add_years(o, n) <= today]
            alive = sum(not (c := day(r["CLSBIZ_YMD"])) or c >= add_years(day(r["LCPMT_YMD"]), n) for r in g)
            cells.append(f"{alive}/{len(g)} {alive / len(g):.0%}" if g and len(g) == opened[y] else "-")
        print(y, *cells)
