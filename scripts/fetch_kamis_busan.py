"""KAMIS 부산 소매가(전통시장·대형유통)를 받아 표로 만든다. 키가 필요 없는 공개 조회 화면을 쓴다.

실행: python scripts/fetch_kamis_busan.py 2026-12-24
- 원본: yujin/raw/kamis/ (올리지 않음, 이미 받은 것은 다시 받지 않음)
- 결과: yujin/data/kamis_busan_<조사일>.csv
- 끝에 시제품(mvp/assets/sample.json) 값과 달라진 재료를 보여 준다. 시제품 값은 바꾸지 않는다.
주의: 여기의 '전통시장'은 KAMIS가 조사한 부산 전통시장이며 부전시장 값이 아니다.
"""
import csv, html, json, re, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "yujin"
URL = ("https://www.kamis.or.kr/customer/price/agricultureRetail/bizcondition/catalogue.do"
       "?action=daily&regday={d}&countycode=2100&itemcategorycode={c}&convert_kg_yn=N")
CATEGORIES = {"100": "식량작물", "200": "채소류", "300": "특용작물", "400": "과일류", "600": "수산물"}
# 시제품 재료 ↔ KAMIS (품목, 품종_단위, 등급, 판매 단위로 바꾸는 곱)
MATCH = {
    "onion": ("양파", "양파(1kg)", "상품", 1), "leek": ("파", "대파(1kg)", "상품", 1),
    "potato": ("감자", "수미(노지)(100g)", "상품", 5), "cabbage": ("양배추", "양배추(1포기)", "상품", 1),
    "zucchini": ("호박", "애호박(1개)", "상품", 1), "napa": ("알배기배추", "알배기배추(1포기)", "상품", 1),
    "oyster_m": ("느타리버섯", "애느타리버섯(100g)", "상품", 2), "enoki": ("팽이버섯", "팽이버섯(150g)", "상품", 1),
    "mackerel": ("고등어", "국산(냉장)(1마리)", "中", 1), "shrimp": ("새우", "흰다리새우(수입냉동)(10마리)", "-", 1),
}


def download(day, code):
    path = ROOT / "raw" / "kamis" / f"{day}_{code}.html"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(URL.format(d=day, c=code), headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            path.write_bytes(r.read())
        time.sleep(1)
    return path.read_text(encoding="utf-8")


def parse(page, day):
    """rowspan을 풀어 (조사일 목록, 행 목록)을 돌려준다. 그날 조사값이 없으면 멈춘다."""
    m = re.search(r'(?s)<table[^>]*id="itemTable_1".*?</table>', page)
    table = m.group(0) if m else ""
    if "검색조건에 해당하는 데이터가 없습니다" in table or not table:
        last = re.search(r"가장 최근 조사일은.*?(\d{4}-\d{2}-\d{2})", table, re.S)
        sys.exit(f"{day}에는 조사값이 없습니다. 최근 조사일: {last.group(1) if last else '[확인 필요]'}")
    heads = re.findall(r"(당일|\d+일전|\d+주일전)\s*\((\d+)/(\d+)\)", table)
    if not heads or heads[0][0] != "당일":
        sys.exit(f"{day}의 당일 값이 아직 없습니다. 앞 날짜로 다시 실행하세요.")
    days = [f"{int(a):02d}{int(b):02d}" for _, a, b in heads]
    rows, span = [], [["", 0], ["", 0]]
    for tr in re.findall(r"(?s)<tr.*?</tr>", table):
        cells = [(a, " ".join(html.unescape(re.sub("<[^>]+>", " ", c)).split())) for a, c in re.findall(r"(?s)<td([^>]*)>(.*?)</td>", tr)]
        if not cells:
            continue
        names = []
        for k in (0, 1):
            if span[k][1] == 0:
                attr, text = cells.pop(0)
                n = re.search(r'rowspan="(\d+)"', attr)
                span[k] = [text, int(n.group(1)) if n else 1]
            span[k][1] -= 1
            names.append(span[k][0])
        grade, *values = [t for _, t in cells]
        if len(values) != 2 * len(days) + 2:
            sys.exit(f"표 모양이 바뀌었습니다: {names} {values}")
        rows.append(names + [grade] + [re.sub(r"\D", "", v) for v in values[:2 * len(days)]])
    return days, rows


def main():
    if len(sys.argv) != 2 or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", sys.argv[1]):
        sys.exit("날짜를 넣으세요. 예: python scripts/fetch_kamis_busan.py 2026-12-24")
    day, days, out = sys.argv[1], None, []
    for code, name in CATEGORIES.items():
        d, rows = parse(download(day, code), day)
        if days and d != days:
            sys.exit(f"{name}의 조사일이 다릅니다: {d} / {days}")
        days = d
        out += [[name] + r for r in rows]
    path = ROOT / "data" / f"kamis_busan_{day}.csv"
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["분류", "품목", "품종_단위", "등급"] + [f"부산{k}_{d}" for d in days for k in ("전통시장", "대형유통")])
        w.writerows(out)
    print(f"{path.name}: {len(out)}행, 조사일 {', '.join(days)}")

    sample = json.loads((ROOT / "mvp/assets/sample.json").read_text(encoding="utf-8"))
    print(f"\n시제품 값({sample['meta']['price_date']})과 견줌")
    for i in sample["ingredients"]:
        key = MATCH.get(i["ingredient_id"])
        row = next((r for r in out if key and tuple(r[1:4]) == key[:3]), None)
        now = int(row[4]) * key[3] if row and row[4] else None
        print(f"  {i['name']} {i['pack_label']}: {i['price']:,}원 → " + (f"{now:,}원" if now else "이 표에 없음"))


if __name__ == "__main__":
    main()
