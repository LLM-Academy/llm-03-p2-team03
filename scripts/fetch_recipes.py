"""레시피 공공데이터 두 곳을 모두 받아 yujin/raw/recipes/ 에 저장한다.

실행: python scripts/fetch_recipes.py
- 농정원 레시피(기본·재료·과정): https://data.mafra.go.kr  .env 의 MAFRA_KEY
- 식약처 조리식품 레시피 DB(COOKRCP01): https://www.foodsafetykorea.go.kr/api/  .env 의 FOODSAFETY_KEY
- 키는 출력하지 않는다. 한 번에 1,000건씩 약 13회 호출한다(하루 한도 1,000회, 2026-12-28 확인).
- 받은 건수가 기관이 알려 준 전체 건수와 다르면 저장하지 않고 멈춘다.
"""
import json, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "yujin" / "raw" / "recipes"
STEP = 1000
MAFRA = "http://211.237.50.150:7080/openapi/{key}/json/{svc}/{a}/{b}"
FOOD = "http://openapi.foodsafetykorea.go.kr/api/{key}/{svc}/json/{a}/{b}"
SOURCES = {  # 저장 이름: (주소, 키 이름, 서비스, 전체 건수 항목)
    "mafra_info": (MAFRA, "MAFRA_KEY", "Grid_20150827000000000226_1", "totalCnt"),
    "mafra_ingredient": (MAFRA, "MAFRA_KEY", "Grid_20150827000000000227_1", "totalCnt"),
    "mafra_step": (MAFRA, "MAFRA_KEY", "Grid_20150827000000000228_1", "totalCnt"),
    "foodsafety": (FOOD, "FOODSAFETY_KEY", "COOKRCP01", "total_count"),
}


def load_env():
    env = {}
    for line in (ROOT / ".env").read_text(encoding="utf-8-sig").splitlines():
        name, _, value = line.partition("=")
        env[name.strip()] = value.strip().strip("\"'")
    return env


ENV = load_env()


def page(name, a):
    url, key_name, svc, total_name = SOURCES[name]
    key = ENV.get(key_name)
    if not key:
        raise RuntimeError(f".env 에 {key_name} 이 없습니다.")
    try:
        with urllib.request.urlopen(url.format(key=key, svc=svc, a=a, b=a + STEP - 1), timeout=50) as r:
            body = r.read().decode("utf-8", "replace")
    except OSError as e:
        raise RuntimeError(f"{name} {a}번부터: {e}".replace(key, "***")) from None
    try:
        d = json.loads(body)[svc]
        return int(d[total_name]), d["row"]
    except (ValueError, KeyError):
        raise RuntimeError(f"{name} 응답 오류: {body[:300]}".replace(key, "***")) from None


def fetch(name):
    total, rows = page(name, 1)
    for a in range(1 + STEP, total + 1, STEP):
        rows += page(name, a)[1]
    if len(rows) != total:
        raise RuntimeError(f"{name}: 전체 {total}건인데 {len(rows)}건만 받았습니다.")
    # 빈 칸과 조리 단계 사진 주소는 쓰지 않으므로 뺀다.
    rows = [{k: v for k, v in r.items() if v not in ("", None) and not k.startswith("MANUAL_IMG")} for r in rows]
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.json").write_text(
        json.dumps({"fetched": date.today().isoformat(), "total": total, "rows": rows}, ensure_ascii=False, indent=0), encoding="utf-8")
    return total


if __name__ == "__main__":
    failed = False
    with ThreadPoolExecutor(4) as pool:
        for name, job in [(n, pool.submit(fetch, n)) for n in SOURCES]:
            try:
                print(f"{name}: {job.result()}건 저장")
            except RuntimeError as e:
                failed = True
                print("실패 -", e)
    sys.exit(failed)
