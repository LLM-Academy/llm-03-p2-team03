"""부산진구 휴게음식점 인허가 자료를 받아 전포동 커피숍 생존 비율을 센다.

실행: python project2/fetch_cafes.py <키가 든 .env 경로>
.env 에 DATA_GO_KR_KEY=... 가 있어야 한다. 전화번호·상호는 저장하지 않는다.
원자료는 project2/raw/ (git에 안 올라감).
"""
import csv, json, re, sys, time, urllib.parse, urllib.request
from collections import Counter
from datetime import date
from pathlib import Path

URL = "https://apis.data.go.kr/1741000/rest_cafes_v2/info_v2"
HERE = Path(__file__).parent
KEEP = ["MNG_NO", "BZSTAT_SE_NM", "SALS_STTS_NM", "DTL_SALS_STTS_NM", "LCPMT_YMD", "CLSBIZ_YMD",
        "LOTNO_ADDR", "ROAD_NM_ADDR", "CRD_INFO_X", "CRD_INFO_Y", "LCTN_AREA", "DAT_UPDT_PNT"]
COLUMNS = KEEP + ["NAME_CAFE"]  # 상호에 카페·커피가 있는지 여부만 남긴다
NAME_PATTERN = re.compile("카페|까페|커피|cafe|café|coffee", re.I)


def load_key(path):
    for line in open(path, encoding="utf-8-sig"):
        if line.startswith("DATA_GO_KR_KEY="):
            return urllib.parse.unquote(line.split("=", 1)[1].strip().strip("\"'"))
    sys.exit("DATA_GO_KR_KEY 가 없습니다")


def fetch(key, url=URL):
    rows, page = [], 1
    while True:
        q = {"serviceKey": key, "pageNo": page, "numOfRows": 100, "returnType": "json",
             "cond[OPN_ATMY_GRP_CD::EQ]": "3290000"}  # 부산진구
        for attempt in range(3):
            try:
                with urllib.request.urlopen(url + "?" + urllib.parse.urlencode(q), timeout=60) as r:
                    res = json.load(r)["response"]
                break
            except Exception as e:  # 주소에 키가 들어 있으므로 오류 종류만 알린다
                if attempt == 2:
                    sys.exit(f"{page}쪽 요청 실패: {type(e).__name__}")
                time.sleep(3)
        if res["header"]["resultCode"] != "0":
            sys.exit(f"API 오류: {res['header']}")
        items = res["body"]["items"]["item"]
        rows += [{**{k: it.get(k) for k in KEEP},
                  "NAME_CAFE": "Y" if NAME_PATTERN.search(it.get("BPLC_NM") or "") else ""} for it in items]
        total = int(res["body"]["totalCount"])
        if len(rows) >= total or not items:
            if len(rows) != total:
                sys.exit(f"건수 불일치: {len(rows)} / {total}")
            return rows
        page += 1


def day(s):
    s = (s or "").replace("-", "")[:8]
    return date(int(s[:4]), int(s[4:6]), int(s[6:])) if len(s) == 8 else None


def add_years(d, n):
    try:
        return d.replace(year=d.year + n)
    except ValueError:
        return d.replace(year=d.year + n, day=28)


def main():
    rows = fetch(load_key(sys.argv[1] if len(sys.argv) > 1 else HERE / ".env"))
    (HERE / "raw").mkdir(exist_ok=True)
    with open(HERE / "raw" / "busanjin_rest_cafes.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, COLUMNS)
        w.writeheader()
        w.writerows(rows)

    asof = max(r["DAT_UPDT_PNT"] for r in rows if r["DAT_UPDT_PNT"])[:10]
    today = date.fromisoformat(asof)
    dong = [r for r in rows if "전포동" in (r["LOTNO_ADDR"] or "") + (r["ROAD_NM_ADDR"] or "")]
    cafe = [r for r in dong if r["BZSTAT_SE_NM"] == "커피숍"]
    print(f"자료 기준 {asof} | 부산진구 {len(rows)} | 전포동 {len(dong)} | 전포동 커피숍 {len(cafe)}")
    print("상태:", dict(Counter(r["SALS_STTS_NM"] for r in cafe)))
    print("폐업 상태인데 폐업일 없음:", sum("폐업" in r["SALS_STTS_NM"] and not day(r["CLSBIZ_YMD"]) for r in cafe))
    print("인허가일 없음:", sum(not day(r["LCPMT_YMD"]) for r in cafe))
    opened = Counter(day(r["LCPMT_YMD"]).year for r in cafe if day(r["LCPMT_YMD"]))
    closed = Counter(day(r["CLSBIZ_YMD"]).year for r in cafe if day(r["CLSBIZ_YMD"]))
    print("연도 | 개업 | 폐업")
    for y in range(2015, today.year + 1):
        print(y, opened[y], closed[y])
    print("개업 연도 | 1년 뒤 남음 | 3년 뒤 남음 (해당 기간이 다 지난 가게만)")
    for y in range(2017, today.year):
        cells = []
        for n in (1, 3):
            g = [r for r in cafe if (o := day(r["LCPMT_YMD"])) and o.year == y and add_years(o, n) <= today]
            alive = sum(1 for r in g if not (c := day(r["CLSBIZ_YMD"])) or c >= add_years(day(r["LCPMT_YMD"]), n))
            full = len(g) == opened[y]
            cells.append(f"{alive}/{len(g)} {alive / len(g):.0%}" if g and full else "-")
        print(y, *cells)
    short = sum(1 for r in cafe if (c := day(r["CLSBIZ_YMD"])) and (o := day(r["LCPMT_YMD"])) and (c - o).days <= 90)
    print("90일 안에 폐업:", short)


if __name__ == "__main__":
    main()
