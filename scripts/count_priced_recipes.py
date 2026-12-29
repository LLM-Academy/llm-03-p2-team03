"""받은 레시피 가운데 재료 가격을 모두 아는 요리가 몇 개인지 센다. [추정: 이름 맞추기로 직접 계산]

실행: python scripts/fetch_recipes.py 를 먼저 하고, python scripts/count_priced_recipes.py
- 재료 이름이 아래 표와 정확히 같을 때만 가격이 있다고 본다. 부위가 다른 고기(닭가슴살, 삼겹살 등)는 없다고 본다.
- 결과 목록은 yujin/raw/recipes/priced.json (올리지 않음)
"""
import csv, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
Y = Path(__file__).resolve().parent.parent / "yujin"
RAW = Y / "raw" / "recipes"

def table(text):
    out = {}
    for line in text.strip().splitlines():
        name, _, alias = line.partition(":")
        for a in [name, *alias.split()]:
            out[a.strip()] = name.strip()
    return out

# 시제품에 이미 가격이 있는 재료 15개
NOW = table("""양파:다진양파 양파즙
대파:파 다진파 다진대파 송송썬대파 흰대파
감자:
양배추:양배추잎
애호박:호박
알배추:알배기배추
애느타리버섯:느타리버섯 느타리
팽이버섯:팽이
콩나물:
두부:으깬두부
달걀:계란 계란노른자 계란흰자 달걀흰자 달걀노른자 삶은달걀 흰자 노른자
돼지고기:돼기고기 다진돼지고기 돼지앞다리살 돼지고기앞다리살
닭고기:닭 생닭 영계
고등어:냉동고등어
새우:흰다리새우""")
# 시제품 양념 9개
BASE = table("""쌀:밥 불린쌀 찬밥 멥쌀 쌀밥
식용유:튀김기름 식물성기름 콩기름 카놀라유 포도씨유 현미유
간장:진간장 국간장 저염간장 양조간장 저나트륨간장 조선간장
소금:굵은소금 꽃소금 천일염 저염소금 볶은소금
설탕:황설탕 흑설탕 백설탕
고춧가루:고추가루 고운고춧가루 굵은고춧가루
된장:저염된장
고추장:저염고추장
참기름:
물:생수 뜨거운물 찬물 얼음물""")
# 더 갖추기 쉬운 양념. 가격 없이 "집에 있음"으로 묻는 것을 가정한다.
MORE = table("""후추:후춧가루 흰후추 흰후춧가루 통후추 검은후추
식초:사과식초
깨:깨소금 통깨 참깨 검은깨
맛술:청주 미림 정종 술 소주 요리술 조미술
물엿:올리고당 요리당 꿀 조청 매실청 매실액
밀가루:부침가루 튀김가루
전분:물전분 녹말 녹말가루 감자전분 전분가루 감자전분가루 옥수수전분
들기름:
올리브유:올리브오일
케첩:토마토케첩
마요네즈:
굴소스:
버터:무염버터""")
# scripts/fetch_extra_prices.py 로 값을 찾은 재료 (소비자원 상표 제품, 쇠고기는 aT)
EXTRA_ALIAS = table("""쇠고기:소고기 다진쇠고기 다진소고기 쇠고기불고기감
우유:
햄:
베이컨:
참치:참치통조림 캔참치
게맛살:맛살
어묵:
라면:
소면:국수
당면:
스파게티:스파게티면
김치:배추김치 신김치 묵은지
카레가루:
식빵:
슬라이스치즈:치즈슬라이스
양송이버섯:양송이""")
# KAMIS 표의 (품목, 품종 앞부분) → 재료 이름
KAMIS = {("찹쌀", ""): "찹쌀:불린찹쌀", ("현미", ""): "현미:", ("콩", ""): "콩:흰콩 메주콩", ("팥", ""): "팥:붉은팥", ("녹두", ""): "녹두:",
    ("고구마", ""): "고구마:", ("배추", "가을"): "배추:배춧잎 배추잎", ("시금치", ""): "시금치:", ("상추", "적"): "상추:상춧잎 적상추",
    ("얼갈이배추", ""): "얼갈이배추:얼갈이", ("오이", "다다기"): "오이:", ("호박", "쥬키니"): "주키니:주키니호박 돼지호박 쥬키니",
    ("토마토", ""): "토마토:", ("딸기", ""): "딸기:", ("무", "월동"): "무:무즙", ("당근", ""): "당근:다진당근",
    ("풋고추", "풋고추"): "풋고추:청고추 고추 풋고추 청양고추", ("풋고추", "꽈리"): "꽈리고추:", ("붉은고추", ""): "홍고추:붉은고추 다진홍고추",
    ("파", "쪽파"): "쪽파:실파 다진쪽파", ("생강", ""): "생강:다진생강 생강즙", ("가지", ""): "가지:", ("미나리", ""): "미나리:", ("깻잎", ""): "깻잎:",
    ("부추", ""): "부추:영양부추", ("피망", ""): "피망:청피망 홍피망", ("파프리카", ""): "파프리카:빨강파프리카 노랑파프리카 빨간파프리카 노란파프리카 주황파프리카 붉은파프리카 적파프리카",
    ("깐마늘(국산)", ""): "마늘:다진마늘 통마늘 깐마늘 편마늘", ("브로콜리", ""): "브로콜리:브로코리 브로컬리", ("방울토마토", ""): "방울토마토:",
    ("땅콩", ""): "땅콩:", ("새송이버섯", ""): "새송이버섯:새송이", ("호두", ""): "호두:", ("아몬드", ""): "아몬드:", ("사과", ""): "사과:사과즙",
    ("배", ""): "배:배즙", ("단감", ""): "단감:", ("바나나", ""): "바나나:", ("파인애플", ""): "파인애플:", ("레몬", ""): "레몬:레몬즙", ("아보카도", ""): "아보카도:",
    ("갈치", ""): "갈치:", ("조기", ""): "조기:", ("명태", ""): "명태:동태 생태", ("물오징어", ""): "오징어:", ("마른멸치", ""): "멸치:잔멸치 국물용멸치 국멸치 마른멸치",
    ("김", ""): "김:구운김", ("마른미역", ""): "미역:마른미역 건미역 불린미역", ("굴", ""): "굴:", ("새우젓", ""): "새우젓:", ("멸치액젓", ""): "멸치액젓:액젓",
    ("전복", ""): "전복:", ("꽃게", ""): "꽃게:", ("홍합", "깐"): "홍합:홍합살", ("가리비", ""): "가리비:", ("건다시마", ""): "다시마:건다시마",
    ("바지락", ""): "바지락:", ("낙지", ""): "낙지:", ("꼬막", ""): "꼬막:"}

market = {}
for r in csv.DictReader((Y / "data/kamis_busan_2026-12-24.csv").open(encoding="utf-8-sig")):
    if r["부산전통시장_1224"]:
        for (item, kind), names in KAMIS.items():
            if r["품목"] == item and r["품종_단위"].startswith(kind):
                market.update(table(names))

extra_file = max((Y / "data").glob("extra_prices_*.csv"))
found = {r["재료"] for r in csv.DictReader(extra_file.open(encoding="utf-8-sig"))}
EXTRA = {a: n for a, n in EXTRA_ALIAS.items() if n in found}

def clean(name):
    name = re.sub(r"\([^)]*(?:\)|$)|\[[^\]]*\]|\s|[*•·○\-①②③]", "", name)
    return re.sub(r"(다진것|채썬것|불린것|썬것|데친것)$", "", name)

AMOUNT = re.compile(r"\s*\(?\s*(?:(?:약\s*)?[\d½¼¾⅓⅔⅛]|약간|적당량|적당히|조금|소량|적량|한줌|반개)")
HEAD = re.compile(r"^\s*(?:주재료|부재료|필수\s*재료|재료|육수|양념장|양념|소스|고명|장식|드레싱|곁들임|반죽|속재료)\s+")

def food_parts(text):
    """'양파(20g), 당근 5g' 같은 글을 [(이름, 양)]로 나눈다. '양념장 :' 같은 제목은 뺀다."""
    text = re.sub(r"\[[^\]\n]*\]|<[^>]*>|\[[^\[\]\n:]*:", "\n", text)
    # 쉼표 없이 이어 쓴 재료를 나눈다: '떡볶이떡 40g 고추장 8g', '식초 2g. 소금 1g', '느타리(20g) 육수: 쇠고기'
    text = re.sub(r"(\d\s*(?:kg|g|ml|cc)\)?(?:\s*\([^)\n]*\))?)[ .]+(?=[가-힣])", r"\1, ", text)
    text = re.sub(r"(?m)^[^,\n]*?[:：>](?!\d)", "\n", text)
    text = re.sub(r"[●○•■◆▶]", "\n", text)
    out = []
    for line in text.split("\n"):
        items = [i for i in re.split(r",(?![^()]*\))", line) if i.strip(" .-·")]
        for i in items:
            i = HEAD.sub("", re.sub(r"^[^:：(]*[:：](?!\d)", "", i))
            m = AMOUNT.search(i)
            if m is None:  # 괄호 안에 설명이 먼저 나오는 경우: 연어(훈제연어, 120g)
                m2 = re.search(r"\(.*\d", i)
                if m2 is None and len(items) == 1:
                    continue  # 한 줄에 홀로 있고 양이 없으면 제목으로 본다
                out.append((clean(i[:m2.start()] if m2 else i), i[m2.start():] if m2 else ""))
            elif m.start() > 0:
                out.append((clean(i[:m.start()]), i[m.start():]))
    return [(n, a) for n, a in out if n]

L = lambda n: json.loads((RAW / f"{n}.json").read_text(encoding="utf-8"))["rows"]
ings, steps = defaultdict(list), {r["RECIPE_ID"] for r in L("mafra_step")}
for r in L("mafra_ingredient"):
    ings[r["RECIPE_ID"]].append((clean(r["IRDNT_NM"]), r.get("IRDNT_CPCTY", "")))
recipes, no_parts = [], 0
for r in L("mafra_info"):
    if ings[r["RECIPE_ID"]] and r["RECIPE_ID"] in steps:
        recipes.append({"src": "농정원", "id": r["RECIPE_ID"], "name": r["RECIPE_NM_KO"], "type": r["TY_NM"], "min": int(re.sub(r"\D", "", r.get("COOKING_TIME", "")) or 0), "parts": ings[r["RECIPE_ID"]]})
    else:
        no_parts += 1
for r in L("foodsafety"):
    p = food_parts(r.get("RCP_PARTS_DTLS", ""))
    if p and "MANUAL01" in r:
        recipes.append({"src": "식약처", "id": r["RCP_SEQ"], "name": r["RCP_NM"], "type": r["RCP_PAT2"], "min": None, "parts": p})
    else:
        no_parts += 1

seen, uniq = set(), []
for r in recipes:
    k = re.sub(r"\s", "", r["name"])
    if k not in seen:
        seen.add(k); uniq.append(r)
NOT_MEAL = {"후식", "기타", "떡/한과", "빵/과자", "양념장", "도시락/간식"}
meals = [r for r in uniq if r["type"] not in NOT_MEAL]

def count(label, known):
    ok = [r for r in meals if all(n in known for n, _ in r["parts"])]
    src = Counter(r["src"] for r in ok)
    print(f"{label}: {len(ok)}개 (농정원 {src['농정원']}, 식약처 {src['식약처']}), 그중 30분 이하로 적힌 것 {sum(1 for r in ok if r['min'] and r['min'] <= 30)}")
    return ok

SEASON = {**BASE, **MORE}
GRAM = re.compile(r"\d\s*(?:g|kg|ml|cc|L)\b", re.I)
def grams(rs):
    """사야 하는 재료의 양이 모두 g·ml로 적혀 단위를 바꾸지 않아도 되는 요리 수"""
    return sum(all(GRAM.search(a) for n, a in r["parts"] if n not in SEASON) for r in rs)

now = {**NOW, **BASE}
full = {**now, **MORE, **market}
wide = {**full, **EXTRA}

if __name__ == "__main__":
    print(f"재료와 조리법이 다 있는 요리 {len(recipes)} (빠짐 {no_parts}) → 같은 이름 빼면 {len(uniq)} → 간식·양념장 빼면 {len(meals)}")
    count("1. 지금 재료 15 + 양념 9", now)
    count("2. 1 + 흔한 양념", {**now, **MORE})
    ok = count(f"3. 2 + KAMIS 부산 전통시장 재료 {len(set(market.values()))}종", full)
    print(f"   그중 양이 모두 g·ml: {grams(ok)}개")
    near = [r for r in meals if len({n for n, _ in r["parts"] if n not in full}) == 1]
    print(f"   재료 딱 1가지만 가격이 없는 요리: {len(near)}개")
    ok4 = count(f"4. 3 + 새로 가격을 찾은 재료 {len(set(EXTRA.values()))}종", wide)
    print(f"   그중 양이 모두 g·ml: {grams(ok4)}개, 1가지만 없는 요리: {sum(len({n for n, _ in r['parts'] if n not in wide}) == 1 for r in meals)}개")
    print("종류:", dict(Counter(r["type"] for r in ok).most_common()))

    # 가격을 하나씩 더 구할 때 가장 많이 늘어나는 재료
    known, gain = set(wide), []
    for _ in range(15):
        c = Counter()
        for r in meals:
            miss = {n for n, _ in r["parts"] if n not in known}
            if len(miss) == 1:
                c[miss.pop()] += 1
        if not c: break
        n, k = c.most_common(1)[0]
        known.add(n); gain.append(f"{n} +{k}")
    print("다음에 가격을 구할 재료:", ", ".join(gain))
    print("이 15종까지 구하면:", sum(all(n in known for n, _ in r["parts"]) for r in meals))
    (RAW / "priced.json").write_text(json.dumps(ok, ensure_ascii=False, indent=0), encoding="utf-8")
    if "-v" in sys.argv:
        for r in ok[::max(1, len(ok) // 30)]: print(r["src"], r["name"], [n for n, _ in r["parts"]])
        print(Counter(n for r in meals for n, _ in r["parts"] if n not in wide).most_common(130))
