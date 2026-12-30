"""뭐해먹장에 쓸 공공데이터 API 3개가 열리는지, 필요한 값이 있는지 확인한다.

실행: python scripts/probe_market_apis.py          (3개 모두)
      python scripts/probe_market_apis.py at       (at / price / shop 중 하나만)
- 맨 위 폴더 .env 의 DATA_GO_KR_KEY 를 쓴다. 키는 출력하지 않는다.
- 화면에만 보여 주고 저장하지 않는다. 한 번에 30회 미만으로 호출한다.
- 하루 한도(개발용, 2026-12-28 확인): aT 10,000회, 소비자원 2,000회, 상가정보 10,000회
"""
import json, re, sys, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import date, timedelta
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
AT = "https://apis.data.go.kr/B552845/perDay/price"                      # aT 일별 도·소매 가격
PRICE = "https://apis.data.go.kr/B551919/ProductPriceInfoService"        # 한국소비자원 생필품 가격
SHOP = "https://apis.data.go.kr/B553077/api/open/sdsc2"                  # 상가(상권)정보

# 시제품 재료 → aT (부류코드, 품목코드). 출처: 15156057 첨부 코드표. 두부는 코드표에 없다.
# 축산물은 소매 값이 있는 코드(9903, 4304, 9901)를 쓴다. 시장 이름 없이 부산 값만 나온다. 콩나물은 소매 값이 없다.
ITEMS = {
    "양파": ("200", "245"), "대파": ("200", "246"), "감자": ("100", "152"), "양배추": ("200", "212"),
    "애호박": ("200", "224"), "알배추": ("200", "279"), "애느타리버섯": ("300", "315"), "팽이버섯": ("300", "316"),
    "콩나물": ("200", "265"), "달걀": ("500", "9903"), "돼지고기": ("500", "4304"), "닭고기": ("500", "9901"),
    "고등어": ("600", "611"), "새우": ("600", "654"),
}
BUSAN, BUJEON = "2100", "0210022"  # 부산, 부전시장
# 부전시장 어림 좌표 [확인 필요: 전국전통시장표준데이터의 위도·경도로 바꾸기]
LAT, LON, RADIUS = 35.1622, 129.0613, 150


def load_key():
    path = Path(__file__).resolve().parent.parent / ".env"
    if path.exists():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "DATA_GO_KR_KEY" and value.strip():
                return value.strip().strip("\"'")
    sys.exit(f"키가 없습니다. {path} 에 DATA_GO_KR_KEY=키 를 넣으세요.")


def get(url, key_name="serviceKey", **params):
    """(본문, 오류)를 돌려준다. Encoding 키와 Decoding 키를 모두 받는다."""
    full = f"{url}?{key_name}={urllib.parse.quote(KEY, safe='%')}&{urllib.parse.urlencode(params)}"
    try:
        with urllib.request.urlopen(full, timeout=60) as r:
            return r.read().decode("utf-8", "replace"), None
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:200]
        return "", f"HTTP {e.code} {body}".replace(KEY, "***")
    except OSError as e:
        return "", str(e).replace(KEY, "***")


def as_json(body):
    try:
        return json.loads(body)
    except ValueError:
        return None


def xml_rows(body, id_tag):
    """id_tag 를 자식으로 가진 요소를 모두 dict 로 바꾼다."""
    try:
        root = ET.fromstring(body)
    except ET.ParseError:
        return []
    return [{c.tag: (c.text or "").strip() for c in e} for e in root.iter() if e.find(id_tag) is not None]


def probe_at():
    print("\n== 1. aT 일별 도·소매 가격 (최근 14일, 소매)")
    end, start = date.today(), date.today() - timedelta(days=14)
    for name, (ctgry, item) in ITEMS.items():
        body, err = get(AT, returnType="JSON", pageNo=1, numOfRows=1000, **{
            "cond[exmn_ymd::GTE]": f"{start:%Y%m%d}", "cond[exmn_ymd::LTE]": f"{end:%Y%m%d}",
            "cond[se_cd::EQ]": "01", "cond[ctgry_cd::EQ]": ctgry, "cond[item_cd::EQ]": item, "cond[sgg_cd::EQ]": BUSAN})
        data = as_json(body)
        if err or data is None:
            print("  실패:", err or body[:200].replace(KEY, "***"))
            return
        res = data.get("response", data)
        items = (res.get("body") or {}).get("items") or {}
        found = items.get("item") or [] if isinstance(items, dict) else items
        rows = found if isinstance(found, list) else [found]
        if not rows:
            print(f"  {name}: 값 없음")
            continue
        last = max(r["exmn_ymd"] for r in rows)
        today = [r for r in rows if r["exmn_ymd"] == last]
        bujeon = sum(r.get("mrkt_cd") == BUJEON for r in today)
        print(f"  {name}: 최근 조사일 {last}, {len(today)}행, 그중 부전시장 {bujeon}행")
        for r in sorted(today, key=lambda r: r.get("mrkt_cd") != BUJEON)[:8]:
            print(f"     {r.get('sgg_nm')} {r.get('mrkt_nm') or '(시장 이름 없음)'} | {r.get('vrty_nm')} {r.get('grd_nm')} "
                  f"{r.get('unit_sz')}{r.get('unit')} | {r.get('exmn_dd_prc')}원")


def probe_price():
    print("\n== 2. 한국소비자원 생필품 가격 (두부·콩나물·달걀·고기)")
    body, err = get(f"{PRICE}/getProductInfoSvc.do", "ServiceKey")
    goods = xml_rows(body, "goodId")
    if err or not goods:
        print("  실패:", err or body[:200].replace(KEY, "***"))
        return
    hits = [g for g in goods if re.search("두부|콩나물|계란|달걀|돼지|삼겹|닭고기|생닭", g.get("goodName", ""))]
    print(f"  상품 {len(goods)}개, 그중 찾는 재료 {len(hits)}개")
    for g in hits[:30]:
        print("    ", g["goodId"], g.get("goodName"))
    body, err = get(f"{PRICE}/getStoreInfoSvc.do", "ServiceKey")
    stores = {s["entpId"]: s.get("entpName") for s in xml_rows(body, "entpId")
              if "부산" in s.get("roadAddrBasic", "") + s.get("plmkAddrBasic", "")}
    print(f"  부산 판매점 {len(stores)}곳" + (f" (실패: {err})" if err else ""))
    tofu = next((g for g in hits if "두부" in g["goodName"]), hits[0] if hits else None)
    if not tofu:
        return
    friday = date.today() - timedelta(days=(date.today().weekday() - 4) % 7)
    for day in (friday - timedelta(weeks=w) for w in range(4)):  # 조사일은 금요일
        body, err = get(f"{PRICE}/getProductPriceInfoSvc", goodInspectDay=f"{day:%Y%m%d}", goodId=tofu["goodId"])
        rows = xml_rows(body, "goodPrice")
        if rows:
            break
    busan = [r for r in rows if r.get("entpId") in stores]
    print(f"  {tofu['goodName']} 조사일 {day}: 전국 {len(rows)}곳, 부산 {len(busan)}곳" + (f" (실패: {err})" if err else ""))
    for r in busan[:5]:
        print(f"     {stores[r['entpId']]} {r['goodPrice']}원")


def probe_shop():
    print(f"\n== 3. 상가(상권)정보 (부전시장 어림 좌표 반경 {RADIUS}m)")
    body, err = get(f"{SHOP}/storeListInRadius", "ServiceKey", pageNo=1, numOfRows=1000,
                    radius=RADIUS, cx=LON, cy=LAT, type="json")
    data = as_json(body)
    if err or data is None:
        print("  실패:", err or body[:200].replace(KEY, "***"))
        return
    rows = (data.get("body") or {}).get("items") or []
    print(f"  전체 {(data.get('body') or {}).get('totalCount')}곳, 기준 {(data.get('header') or {}).get('stdrYm')}")
    kinds, roads = {}, {}
    for r in rows:
        kinds[r.get("indsSclsNm")] = kinds.get(r.get("indsSclsNm"), 0) + 1
        roads[r.get("rdnm")] = roads.get(r.get("rdnm"), 0) + 1
    top = lambda d, n: ", ".join(f"{k} {v}" for k, v in sorted(d.items(), key=lambda x: -x[1])[:n])
    print("  업종:", top(kinds, 20))
    print("  도로(좌표가 맞는지 확인용):", top(roads, 5))


if __name__ == "__main__":
    probes = {"at": probe_at, "price": probe_price, "shop": probe_shop}
    picked = sys.argv[1:] or list(probes)
    if any(p not in probes for p in picked):
        sys.exit("at, price, shop 가운데 고르세요.")
    KEY = load_key()
    for p in picked:
        probes[p]()
