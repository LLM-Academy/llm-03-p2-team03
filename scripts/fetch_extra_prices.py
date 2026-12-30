"""KAMIS 부산 전통시장 표에 없는 재료의 부산 소매가를 받아 yujin/data/extra_prices_<오늘>.csv 로 저장한다.

실행: python scripts/fetch_extra_prices.py      (.env 의 DATA_GO_KR_KEY, 약 33회 호출)
- 쇠고기·돼지갈비·표고버섯·단호박: aT 일별 도·소매 가격 https://www.data.go.kr/data/15156057/openapi.do (시장 이름 없는 부산 값)
- 나머지: 한국소비자원 생필품 가격 https://www.data.go.kr/data/15158701/openapi.do
  부산 판매점의 가운데 값. 부산 값이 없으면 전국 가운데 값을 쓰고 그렇게 적는다.
- 전통시장 값이 아니다. 마트·편의점 등에서 파는 상표 제품 하나의 값이다.
"""
import csv, statistics, sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import probe_market_apis as P

sys.stdout.reconfigure(encoding="utf-8")
GOODS = {"우유": ("224", 1000), "햄": ("1694", 300), "베이컨": ("1509", 330), "참치": ("572", 150), "게맛살": ("1212", 300),
         "어묵": ("1217", 400), "라면": ("237", 600), "소면": ("821", 900), "당면": ("1185", 300), "스파게티": ("1772", 500),
         "김치": ("1436", 1900), "카레가루": ("333", 100), "식빵": ("1341", 420), "슬라이스치즈": ("1610", 360), "양송이버섯": ("931", 100),
         "냉동만두": ("1680", 900), "캔햄": ("1263", 200), "비엔나": ("1256", 600),
         "치킨너겟": ("1814", 480), "봉지우동": ("1801", 253), "국물떡볶이": ("1810", 424)}
AT_SRC, PRICE_SRC = "https://www.data.go.kr/data/15156057/openapi.do", "https://www.data.go.kr/data/15158701/openapi.do"
P.KEY = P.load_key()


def beef():
    end = date.today()
    body, err = P.get(P.AT, returnType="JSON", pageNo=1, numOfRows=1000, **{
        "cond[exmn_ymd::GTE]": f"{end - timedelta(days=14):%Y%m%d}", "cond[exmn_ymd::LTE]": f"{end:%Y%m%d}",
        "cond[se_cd::EQ]": "01", "cond[ctgry_cd::EQ]": "500", "cond[item_cd::EQ]": "4301", "cond[sgg_cd::EQ]": P.BUSAN})
    rows = [r for r in P.as_json(body)["response"]["body"]["items"]["item"] if (r["vrty_nm"], r["grd_nm"]) == ("설도", "1등급")]
    r = max(rows, key=lambda r: r["exmn_ymd"])
    assert r["unit"] == "g", r
    return ["쇠고기", "국내산 설도 1등급", int(float(r["unit_sz"])), int(float(r["exmn_dd_prc"])), r["exmn_ymd"], "부산", 1, AT_SRC]


def at_one(name, cat, item, kind, grade, label, times):
    """aT 부산 값 하나. 표고버섯·단호박은 일반 상품 값이 없어 친환경(무농약) 전문점 값이다."""
    end = date.today()
    body, err = P.get(P.AT, returnType="JSON", pageNo=1, numOfRows=1000, **{
        "cond[exmn_ymd::GTE]": f"{end - timedelta(days=21):%Y%m%d}", "cond[exmn_ymd::LTE]": f"{end:%Y%m%d}",
        "cond[ctgry_cd::EQ]": cat, "cond[item_cd::EQ]": item, "cond[sgg_cd::EQ]": P.BUSAN})
    rows = [r for r in P.as_json(body)["response"]["body"]["items"]["item"] if (r["vrty_nm"], r["grd_nm"]) == (kind, grade) and r["se_cd"] in ("01", "07")]
    r = max(rows, key=lambda r: r["exmn_ymd"])
    return [name, label, int(float(r["unit_sz"])) * times, int(float(r["exmn_dd_prc"])), r["exmn_ymd"], "부산", 1, AT_SRC]


AT_MORE = [("돼지갈비", "500", "4304", "갈비", "갈비", "국내산 돼지갈비", 1), ("표고버섯", "300", "322", "표고버섯", "무농약", "친환경 무농약 표고버섯", 1),
           ("단호박", "200", "224", "단호박", "무농약", "친환경 무농약 단호박", 1000)]  # 끝 숫자: kg이면 g으로 바꾸는 값


def goods(item):
    name, (gid, grams) = item
    friday = date.today() - timedelta(days=(date.today().weekday() - 4) % 7)
    for day in (friday - timedelta(weeks=w) for w in range(4)):
        body, _ = P.get(f"{P.PRICE}/getProductPriceInfoSvc", goodInspectDay=f"{day:%Y%m%d}", goodId=gid)
        rows = P.xml_rows(body, "goodPrice")
        if rows:
            busan = [int(r["goodPrice"]) for r in rows if r["entpId"] in STORES]
            use = busan or [int(r["goodPrice"]) for r in rows]
            return [name, NAMES[gid], grams, round(statistics.median(use)), f"{day:%Y%m%d}", "부산" if busan else "전국", len(use), PRICE_SRC]
    return None


NAMES = {g["goodId"]: g["goodName"] for g in P.xml_rows(P.get(f"{P.PRICE}/getProductInfoSvc.do", "ServiceKey")[0], "goodId")}
STORES = {s["entpId"] for s in P.xml_rows(P.get(f"{P.PRICE}/getStoreInfoSvc.do", "ServiceKey")[0], "entpId")
          if "부산" in s.get("roadAddrBasic", "") + s.get("plmkAddrBasic", "")}
with ThreadPoolExecutor(6) as ex:
    out = [beef()] + list(ex.map(goods, GOODS.items())) + list(ex.map(lambda a: at_one(*a), AT_MORE))
missing = [n for n, r in zip(["쇠고기", *GOODS, *(a[0] for a in AT_MORE)], out) if r is None]
path = P.Path(__file__).resolve().parent.parent / "yujin" / "data" / f"extra_prices_{date.today()}.csv"
if missing and path.exists():
    sys.exit(f"값을 못 받은 재료가 있어 {path.name} 을 덮어쓰지 않았습니다: {missing}")
with path.open("w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f)
    w.writerow(["재료", "상품", "무게_g", "가격_원", "조사일", "지역", "판매점수", "출처"])
    w.writerows(r for r in out if r)
print(path.name, len(out) - len(missing), "개 저장. 값 없음:", missing or "없음")
