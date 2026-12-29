"""레시피 200개를 골라 검수용 엑셀 yujin/data/recipe_review_<오늘>.xlsx 을 만든다.

실행: fetch_recipes.py, fetch_extra_prices.py 다음에 python scripts/make_recipe_review.py
- 알레르기, g, 도구, 한 끼 구분은 낱말 규칙으로 만든 초안이다. 사람이 확인하기 전에는 화면에 쓰지 않는다.
- 이미 만든 검수표가 있으면 덮어쓰지 않는다. 다시 만들려면 --force.
"""
import csv, json, re, sys
from collections import Counter
from datetime import date
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation
import count_priced_recipes as C

GOAL, FIRST = 200, 50
OUT = C.Y / "data" / f"recipe_review_{date.today()}.xlsx"
SEASON, WIDE = C.SEASON, C.wide
# 빼도 음식이 되는 고명·향 재료. 육수는 맛이 달라지므로 넣지 않았다.
GARNISH = set("실고추 쑥갓 잣 잣가루 파슬리 파슬리가루 무순 월계수잎 바질 바질잎 로즈마리 오레가노 타임 허브 어린잎 어린잎채소 새싹채소 은행 흑임자 치커리 석이버섯 이태리파슬리 꼬치".split())
SIDE = re.compile(r"장아찌|짱아지|김치$|피클|깍두기|소박이|겉절이|생채|나물$|무침|절임|냉채|샐러드|죽$|미음|스프|수프|자반|나박|부각|튀각|장조림|멸치.*볶음|다시마볶음|고추채볶음|오징어채|쌈장$|빠스|우엉조림|연근조림|콩조림")
DROP = re.compile(r"젓갈|육회|소스$|드레싱|주스|차$|이유식|육수$")
SAME = {"마늘", "생강", "대파", "쪽파", "홍고추", "풋고추"}  # 비슷한 요리인지 볼 때 세지 않는 향신 채소

# ---------- 가격표: 재료 → (파는 단위, 무게 g, 무게가 어림인가, 가격, 조사일, 출처) ----------
KAMIS_URL = "https://www.kamis.or.kr/customer/price/agricultureRetail/bizcondition/catalogue.do"
PACK = {"배추": 2500, "주키니": 400, "무": 1500, "오이": 2000, "가지": 450, "파프리카": 200, "브로콜리": 300, "사과": 3000, "배": 6000,
        "단감": 1000, "파인애플": 1000, "레몬": 1200, "아보카도": 200, "갈치": 300, "조기": 100, "명태": 800, "오징어": 300, "김": 25, "전복": 250}
prices = {}
for r in csv.DictReader((C.Y / "data/kamis_busan_2026-12-24.csv").open(encoding="utf-8-sig")):
    for (item, kind), names in C.KAMIS.items():
        name = names.split(":")[0]
        if r["품목"] == item and r["품종_단위"].startswith(kind) and r["부산전통시장_1224"] and name not in prices:
            unit = re.search(r"\(([^()]*)\)$", r["품종_단위"]).group(1)
            m = re.fullmatch(r"(\d+)(kg|g)", unit)
            g = int(m[1]) * (1000 if m[2] == "kg" else 1) if m else PACK[name]
            prices[name] = (f"{r['품종_단위']} {r['등급']}", g, not m, int(r["부산전통시장_1224"]), "2026-12-24", "KAMIS 부산 전통시장 " + KAMIS_URL)
sample = json.loads((C.Y / "mvp/assets/sample.json").read_text(encoding="utf-8"))
for i in sample["ingredients"]:
    name = {"돼지 앞다리살": "돼지고기"}.get(i["name"], i["name"])
    prices[name] = (i["pack_label"], i["pack_g"], "가정" in i["assumption"], i["price"], i["price_date"], "시제품 sample.json: " + i["source"])
for r in csv.DictReader(C.extra_file.open(encoding="utf-8-sig")):
    d = r["조사일"]
    prices[r["재료"]] = (r["상품"], int(r["무게_g"]), False, int(r["가격_원"]), f"{d[:4]}-{d[4:6]}-{d[6:]}", f"{r['지역']} 판매점 {r['판매점수']}곳 {r['출처']}")
lack = {n for n in WIDE.values() if n not in SEASON.values()} - set(prices)
assert not lack, f"가격표에 없는 재료: {lack}"

# ---------- g 바꾸기 ----------
EACH = {"양파": 200, "대파": 100, "쪽파": 10, "감자": 150, "당근": 200, "애호박": 300, "주키니": 400, "오이": 200, "무": 1500, "마늘": 5, "생강": 10, "홍고추": 15,
        "풋고추": 15, "꽈리고추": 5, "달걀": 50, "가지": 150, "피망": 100, "파프리카": 200, "토마토": 200, "방울토마토": 15, "고구마": 200, "배": 500, "사과": 300,
        "레몬": 100, "바나나": 100, "아보카도": 200, "단감": 200, "표고버섯": 20, "양송이버섯": 20, "새송이버섯": 60, "깻잎": 2, "상추": 10, "배추": 2500, "양배추": 2000,
        "알배추": 700, "시금치": 300, "브로콜리": 300, "오징어": 300, "고등어": 250, "갈치": 300, "조기": 100, "명태": 800, "닭고기": 1000, "새우": 20, "낙지": 150,
        "꽃게": 250, "전복": 50, "꼬막": 10, "바지락": 5, "홍합": 10, "굴": 10, "가리비": 30, "두부": 300, "김": 2.5, "다시마": 5, "멸치": 2, "팽이버섯": 150, "식빵": 40,
        "게맛살": 25, "베이컨": 20, "슬라이스치즈": 18, "어묵": 50, "햄": 200, "참치": 150, "라면": 120, "애느타리버섯": 10, "김치": 1900, "부추": 3, "미나리": 5}
LEAF = {"배추": 50, "양배추": 30, "알배추": 20, "김치": 40}
BUNCH = {"쪽파": 300, "부추": 200, "미나리": 200, "시금치": 300, "대파": 1000, "애느타리버섯": 200, "소면": 100}
CUP = {"찹쌀": 170, "팥": 170, "콩": 160, "녹두": 170, "김치": 150, "멸치": 40, "땅콩": 120, "호두": 90, "아몬드": 110}
FRAC = {"½": ".5", "¼": ".25", "¾": ".75", "⅓": ".333", "⅔": ".667", "⅛": ".125"}

def number(t):
    t = t.strip()
    for k, v in FRAC.items():
        t = re.sub(rf"(\d+)\s*{k}", lambda m: str(int(m[1]) + float("0" + v)), t).replace(k, "0" + v)
    t = re.sub(r"(\d+)\s*(?:과|와|\s)\s*(\d+)/(\d+)", lambda m: str(int(m[1]) + int(m[2]) / int(m[3])), t)
    t = re.sub(r"(\d+)/(\d+)", lambda m: str(int(m[1]) / int(m[2])), t)
    ns = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", t)]
    if len(ns) == 2 and re.search(r"[~\-]", t): return sum(ns) / 2
    return ns[0] if len(ns) == 1 else None

NUM = r"((?:\d+\s*(?:과|와|\s)\s*)?\d+/\d+|\d*\s*[½¼¾⅓⅔⅛]|\d+(?:\.\d+)?(?:\s*[~\-]\s*\d+(?:\.\d+)?)?)"

def to_grams(name, amount):
    """(g, 근거). 모르면 (None, 까닭)"""
    broken = re.fullmatch(r"20\d\d-(\d\d)-(\d\d)", amount.strip())  # 농정원 원본에서 1/2 이 2011-01-02 로 깨져 있다
    if broken:
        g, how = to_grams(name, f"{int(broken[1])}/{int(broken[2])}개")
        return g, how + f" (원문 날짜 깨짐 → {int(broken[1])}/{int(broken[2])}로 봄)"
    a = re.sub(r"^반(?=[가-힣])", "1/2", amount.strip(" ()")).replace("한마리", "1마리").replace("한줌", "1줌")
    m = re.search(NUM + r"\s*(kg|g|ml|cc|L)(?![a-z])", a, re.I)
    if m:
        n = number(m[1])
        return (n * (1000 if m[2].lower() in ("kg", "l") else 1), "원문") if n is not None else (None, "읽지 못함")
    if re.search(r"약간|조금|적당|적량|소량", a): return 2, "어림: 약간=2g"
    m = re.search(NUM + r"\s*([가-힣A-Za-z]*)", a)
    n = number(m[1]) if m else None
    if n is not None and n > 100: return None, "숫자가 너무 큼"
    if n is None: return None, "양이 없거나 읽지 못함"
    u = m[2]
    w = None
    if re.match(r"큰술|Ts|T$|큰스푼|스푼|숟", u): w = 15
    elif re.match(r"작은술|ts|t$|티스푼", u): w = 5
    elif u.startswith("컵"): w = CUP.get(name, 200 if name in ("우유",) else 100)
    elif u.startswith(("장", "잎")): w = LEAF.get(name, EACH.get(name))
    elif u.startswith("단"): w = BUNCH.get(name)
    elif u.startswith("줌"): w = 30
    elif u.startswith("토막"): w = 100
    elif u.startswith("통") and name == "마늘": w = 40
    elif u.startswith("모"): w = 300
    elif u.startswith(("줄기", "대")) and name in ("미나리", "부추", "쪽파", "대파"): w = EACH[name] if name != "대파" else 60
    elif u.startswith(("개", "뿌리", "마리", "쪽", "톨", "알", "포기", "통", "봉", "캔", "대", "송이")) or u == "": w = EACH.get(name)
    return (n * w, f"어림: 1{u or '개'}={w}g") if w else (None, f"'{u}' 무게를 모름")

# ---------- 알레르기: 앱의 10가지와, 앱에는 없지만 표시 대상인 것 ----------
APP = {
    "달걀": r"달걀|계란|메추리알|마요네즈|머랭|지단|어묵|맛살|크래미|튀김가루|빵|바게트|만두|마요|머스[타터]드|케이크|카스텔라|과자|쿠키",
    "우유": r"우유|버터|치즈|크림|요거트|요구르트|분유|카레|빵|바게트|햄|소시지|초콜릿|마가린|케이크|과자|쿠키|크래커|요플레|라떼",
    "밀": r"밀가루|통밀|(?<![가-힣])밀(?![가-힣])|박력|강력분|중력분|국수|소면|칼국수|우동|라면|스파게티|파스타|마카로니|펜네|푸실리|빵|바게트|또[띠르]|토르티야|피자|춘권|두반장|맥주|시리얼|오트밀|케이크|과자|쿠키|크래커|크래미|우동면|생면|냉면|쫄면|중화면|메밀면|짬뽕면|부침가루|튀김가루|만두|수제비|유부|어묵|맛살|간장|된장|고추장|쌈장|카레|짜장|춘장|굴소스|돈가스소스|데리야키",
    "대두": r"두부|(?<!땅)콩|두반장|크래미|마가린|대두|유부|두유|비지|간장|된장|고추장|쌈장|춘장|청국장|낫토|메주|식용유|식물성기름|튀김기름|마요네즈|굴소스|어묵|맛살|참치|햄|라면|카레|빵|데리야키|마요",
    "땅콩": r"땅콩",
    "견과류": r"호두|아몬드|잣|캐슈|피스타치오|피칸|헤이즐넛|마카다미아|견과",
    "갑각류": r"새우|대하|꽃게|대게|홍게|게살|게맛살|맛살|크래미|(?<![가-힣])게(?![가-힣])|해물|해산물|크랩|랍스터|가재|김치(?!냉장)|묵은지|깍두기",
    "생선": r"해물|해산물|크래미|멸치젓|젓갈|참조기|가츠오|가쓰|고등어|갈치|조기|명태|동태|생태|북어|황태|코다리|대구|꽁치|삼치|연어|참치|멸치|액젓|까나리|생선|도미|광어|가자미|장어|가다랑어|가쓰오|명란|날치알|어묵|맛살|굴비|아귀|복어|뱅어|김치(?!냉장)|묵은지|깍두기|우스터",
    "조개류": r"조개|바지락|홍합|꼬막|가리비|관자|전복|굴소스|(?<![가-힣])굴(?:[을은과이]|(?![가-힣]))|생굴|굴살|해물|해산물|다슬기|패주|재첩|소라|골뱅이|미더덕",
    "참깨": r"참깨|깨소금|통깨|검은깨|흑임자|참기름|(?<![가-힣])깨(?:[를와]|(?![가-힣]))|볶은깨",
}
OTHER = {"돼지고기": r"돼지|돼기|삼겹|목살|앞다리|베이컨|햄|소시지|스팸|족발|제육|돈육|돈가스|돈까스|돈불|만두", "쇠고기": r"쇠고기|소고기|한우|사골|양지|불고기|차돌|우삼겹|갈비|육포|스테이크",
         "닭고기": r"닭|치킨(?!무)", "오징어(낙지·문어 포함)": r"오징어|낙지|주꾸미|쭈꾸미|문어|한치|꼴뚜기", "토마토": r"토마토|케첩|케찹|스파게티소스", "메밀": r"메밀|막국수|냉면",
         "복숭아": r"복숭아|황도", "아황산류(말린 과일·포도주 등)": r"와인|포도주|건포도|곶감|말린과일|건과일|단무지"}
UNSURE = re.compile(r"육수|소스|만두|다시다|맛선생|조미료|카레|햄|어묵|맛살|김치|라면|통조림|액젓|젓|드레싱|다시물|해물|머스[타터]드|스프|분말|시즈닝|쨈|잼|떡갈비")
TOOL = [("오븐", r"오븐"), ("전자레인지", r"전자\s*레인지"), ("찜기", r"찜기|찜통|찜솥|김이\s*오른|김\s*오른|쪄|찐다|찌고"), ("튀김 냄비", r"튀기|튀겨|튀긴"),
        ("프라이팬", r"팬|볶|부쳐|부친|지져|지진|굽|구워|굽는"), ("냄비", r"냄비|끓|삶|데치|데쳐|데친|조린|조려|졸"), ("믹서", r"믹서|블렌더|갈아|간다"), ("압력솥·밥솥", r"압력솥|밥솥|밥을\s*짓")]

def hits(table, text): return [k for k, p in table.items() if re.search(p, text)]

def build(r):
    parts, raw = r["parts"], [n for n, _ in r["parts"]]
    steps = r["steps"]
    r["missing"] = sorted({n for n in raw if n not in WIDE})
    r["key"] = frozenset(WIDE.get(n, n) for n in raw if n not in SEASON and n not in GARNISH) - SAME
    r["meal"] = r["type"] not in ("밑반찬/김치", "나물/생채/샐러드") and not SIDE.search(r["name"].strip())
    text = " , ".join(raw)
    r["allergy"], r["other"] = hits(APP, text), hits(OTHER, text)
    spoken = " ".join([r["name"], r.get("raw", ""), steps])
    r["hidden"] = [x for x in hits(APP, spoken) + hits(OTHER, spoken) if x not in r["allergy"] + r["other"]]
    r["why"] = "; ".join(f"{k}: {', '.join(dict.fromkeys(n for n in raw if re.search(p, n)))}" for k, p in {**APP, **OTHER}.items() if any(re.search(p, n) for n in raw))
    r["unsure"] = list(dict.fromkeys(n for n in raw if UNSURE.search(n)))
    r["tools"] = [t for t, p in TOOL if re.search(p, steps)]
    r["rows"] = []
    for n, a in parts:
        g, how = to_grams(WIDE.get(n, n), a)
        r["rows"].append((n, a.strip(), WIDE.get(n, ""), g / r["serv"] if g is not None else None, how))
    buy = [x for x in r["rows"] if x[0] not in SEASON]
    r["nog"] = [x[0] for x in buy if x[3] is None]
    r["total"] = sum(x[3] or 0 for x in buy)
    r["guess"] = sum(x[4].startswith("어림") for x in buy)
    r["state"] = "1 가격 다 있음" if not r["missing"] else "2 고명만 가격 없음" if set(r["missing"]) <= GARNISH else "3 가격 1가지 필요" if len(r["missing"]) == 1 else ""
    return r

def load():
    steps, info = {}, {r["RECIPE_ID"]: r for r in C.L("mafra_info")}
    for s in sorted(C.L("mafra_step"), key=lambda s: int(s["COOKING_NO"])):
        steps.setdefault(s["RECIPE_ID"], []).append(s.get("COOKING_DC", "").strip())
    food = {r["RCP_SEQ"]: r for r in C.L("foodsafety")}
    for r in C.meals:
        if r["src"] == "농정원":
            i = info[r["id"]]
            st = steps[r["id"]]
            m = re.search(r"\d+", i.get("QNT", ""))
            r["serv"], r["serv_note"], r["level"] = int(m[0]) if m else 1, i.get("QNT", "안 적힘"), i.get("LEVEL_NM", "")
        else:
            f = food[r["id"]]
            r["raw"] = f.get("RCP_PARTS_DTLS", "")
            st = [re.sub(r"^\d+\.\s*|(?<=[.다])\s*[a-c]$", "", f[k].replace("\n", " ").strip()) for k in sorted(f) if re.fullmatch(r"MANUAL\d\d", k)]
            m = re.search(r"(\d+)\s*인분", f.get("RCP_PARTS_DTLS", ""))
            r["serv"], r["serv_note"], r["level"] = (int(m[1]), m[0], "") if m else (1, "안 적힘 → 1인분으로 봄", "")
        r["steps"] = "\n".join(f"{n}. {s}" for n, s in enumerate(filter(None, st), 1))
        yield build(r)

def plain(name): return re.sub(r"\([^)]*\)|[^가-힣]", "", name).replace("계란", "달걀")

def same_name(a, b): return a == b or (min(len(a), len(b)) >= 5 and (a in b or b in a))

def alike(a, b): return bool(a or b) and len(a & b) / len(a | b) >= 0.75

def pick():
    ing = {i["ingredient_id"]: {"돼지 앞다리살": "돼지고기"}.get(i["name"], i["name"]) for i in sample["ingredients"]}
    seen = [frozenset(ing[x["ingredient_id"]] for x in r["ingredients"]) - SAME for r in sample["recipes"]]  # 시제품에 이미 있는 15개와도 겹치지 않게
    names = [plain(r["name"]) for r in sample["recipes"]]
    pool = [r for r in load() if r["state"] and r["key"] and not DROP.search(r["name"].strip())]
    # 가격 1가지가 필요한 요리는 여러 요리에 나오는 재료부터(드문 이름은 원문이 깨진 경우가 많다)
    common = Counter(n for r in pool if r["state"][0] == "3" for n in r["missing"])
    rare = lambda r: -min(common[r["missing"][0]], 5) if r["state"][0] == "3" else 0
    pool.sort(key=lambda r: (r["state"][0] == "3", rare(r), not r["meal"], r["state"], len(r["nog"]), r["guess"], len(r["parts"]), r["name"]))
    out, similar = [], 0
    for r in pool:
        if any(alike(r["key"], k) for k in seen) or any(same_name(plain(r["name"]), n) for n in names): similar += 1; continue
        names.append(plain(r["name"])); seen.append(r["key"]); out.append(r)
    print(f"후보 {len(pool)} → 비슷한 요리 {similar} 뺌 → {len(out)}:", dict(Counter((r["state"], "한 끼" if r["meal"] else "밑반찬") for r in out)))
    out = out[:GOAL]
    main, first = Counter(), []
    ok = lambda r: r["meal"] and r["state"][0] == "1" and not r["nog"] and not r["hidden"] and (r["min"] or 30) <= 40 and 60 <= r["total"] <= 700 and not {"오븐", "튀김 냄비", "압력솥·밥솥"} & set(r["tools"]) and r["tools"]
    PRO = ["쇠고기", "돼지고기", "닭고기", "오징어", "낙지", "새우", "고등어", "갈치", "조기", "명태", "두부", "달걀"]
    for r in sorted(filter(ok, out), key=lambda r: (r["guess"], len(r["parts"]))):
        p = next((x for x in PRO if x in r["key"]), "그 밖")
        if len(first) < FIRST and main[p] < (12 if p == "그 밖" else 8): main[p] += 1; first.append(r)
    for r in out: r["first"] = any(r is f for f in first)
    print("먼저 볼 것", len(first), dict(main))
    out.sort(key=lambda r: (not r["first"], r["state"], not r["meal"], r["name"]))
    for n, r in enumerate(out, 1): r["no"] = n
    return out

# ---------- 엑셀 ----------
F = "맑은 고딕"
HEADF, FILL, INPUT, WARN = Font(name=F, bold=True, color="FFFFFF"), PatternFill("solid", fgColor="2F4B3C"), PatternFill("solid", fgColor="FFF6CC"), PatternFill("solid", fgColor="FBE3DC")
LINE = Border(bottom=Side(style="thin", color="DDDDDD"))

def sheet(wb, title, heads, widths, row=1):
    ws = wb.create_sheet(title)
    for c, (h, w) in enumerate(zip(heads, widths), 1):
        x = ws.cell(row, c, h); x.font, x.fill, x.alignment = HEADF, FILL, Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[x.column_letter].width = w
    ws.row_dimensions[row].height = 34
    return ws

def finish(ws, freeze):
    ws.freeze_panes = freeze
    ws.auto_filter.ref = ws.dimensions
    for line in ws.iter_rows(min_row=2):
        for x in line:
            x.font = Font(name=F, size=10, color=x.font.color.rgb if x.font.color and x.font.color.type == "rgb" else "000000")
            x.alignment, x.border = Alignment(wrap_text=True, vertical="top"), LINE

def write(rs):
    wb = Workbook(); g = wb.active; g.title = "읽는 법"
    n1 = sum(r["first"] for r in rs)
    guide = [("뭐해먹장 레시피 검수표 (초안)", None), (f"{date.today()} 만듦. 공공데이터 레시피 {len(rs)}개. 팀 검수 전이라 화면에 그대로 쓰지 않는다.", None), ("", None),
        ("검수 순서", None), (f"1. '검수표'에서 묶음이 '먼저'인 {n1}개부터 본다.", None),
        ("2. 재료 원문과 조리법을 읽고 알레르기 초안이 맞는지 본다. '이름·원문·조리법에만 나온 것'과 '확인할 가공품'은 꼭 본다.", None),
        ("3. 노란 칸만 채운다. 검수자는 실명 대신 별명을 쓴다.", None), ("4. g이 틀리면 '재료 상세'의 파란 숫자를 고친다. 재료비가 따라 바뀐다.", None), ("", None),
        ("채우기 예시 (실제 검수 결과가 아님)", None), ("검수자: 별명A / 알레르기: 고침 / 양·조리법: 맞음 / 결정: 넣기 / 메모: 국간장에 밀이 들어 있어 추가", None), ("", None),
        ("검수 현황", None), ("전체", f"=COUNTA(검수표!A2:A{len(rs)+1})"), ("알레르기 확인함", f"=COUNTA(검수표!R2:R{len(rs)+1})"), ("넣기로 한 것", f'=COUNTIF(검수표!T2:T{len(rs)+1},"넣기")'), ("", None),
        ("이 표의 한계", None),
        ("알레르기, g, 도구, 한 끼 구분은 낱말 규칙으로 만든 초안이다. 틀리거나 빠질 수 있다.", None),
        ("재료비는 '추정'이다. 1인분에 쓰는 양 × 100g당 가격이고, 양념과 가격 없는 고명은 0원으로 들어간다. 가격이나 g을 모르는 재료가 있으면 '계산 불가'다. 실제로 장 볼 돈은 묶음으로 사야 해서 더 크다.", None),
        ("식약처 레시피는 대부분 몇 인분인지 적혀 있지 않아 1인분으로 보았다.", None),
        ("가격이 섞여 있다: 채소·수산물은 부산 전통시장, 가공식품은 부산 판매점의 상표 제품 하나, 쇠고기는 부산 설도 1등급 값이다. 시장 가격이 아닌 것이 있다.", None),
        ("쇠고기·돼지고기·닭고기는 부위가 안 적힌 것만 가격을 붙였다. 원문이 다른 부위를 뜻할 수 있다.", None),
        ("알레르기 분류: 앱의 10가지 + 법정 표시 대상 가운데 앱에 없는 것(기타 표시 대상). 표시 대상 근거: https://www.110.go.kr/data/counselView.do?num=B03_668837", None), ("", None),
        ("출처", None), ("농정원 레시피: https://data.mafra.go.kr (기본·과정정보 이용 조건 [확인 필요])", None), ("식약처 조리식품의 레시피 DB: https://www.data.go.kr/data/15060073/openapi.do (이용허락범위 제한 없음)", None)]
    for n, (a, b) in enumerate(guide, 1):
        g.cell(n, 1, a).font = Font(name=F, size=14 if n == 1 else 10, bold=n == 1 or a in ("검수 순서", "검수 현황", "이 표의 한계", "출처") or a.startswith("채우기"))
        g.cell(n, 1).alignment = Alignment(wrap_text=True, vertical="top")
        if b: g.cell(n, 2, b).font = Font(name=F, size=10)
    g.column_dimensions["A"].width, g.column_dimensions["B"].width = 110, 12
    g.sheet_view.showGridLines = False

    ws = sheet(wb, "검수표", ["번호", "묶음", "요리", "구분", "가격 상태", "가격 없는 재료", "인분 (원문)", "시간(분)", "도구 (초안)", "재료 원문", "조리법 원문",
        "알레르기 (초안)", "기타 표시 대상 (초안)", "근거 재료", "이름·원문·조리법에만 나온 것", "확인할 가공품", "검수자(별명)", "알레르기 확인", "양·조리법 확인", "결정", "메모",
        "1인분 재료비 추정(원)", "g 모르는 재료", "살펴볼 점", "출처"], [6, 7, 22, 8, 15, 14, 12, 8, 14, 42, 60, 20, 18, 34, 14, 16, 11, 12, 12, 10, 24, 12, 14, 24, 14])
    d = sheet(wb, "재료 상세", ["번호", "요리", "재료 (원문)", "양 (원문)", "가격표 이름", "1인분 g (초안)", "g 근거", "100g당 가격(원)", "1인분 재료비 추정(원)"], [6, 22, 18, 18, 14, 12, 22, 13, 14])
    p = sheet(wb, "가격표", ["재료", "파는 단위", "무게(g)", "무게 근거", "가격(원)", "100g당(원)", "조사일", "출처"], [14, 30, 9, 10, 10, 11, 12, 80])
    used = sorted({x[2] for r in rs for x in r["rows"] if x[0] not in SEASON and x[2]})
    for n, k in enumerate(used, 2):
        u, gr, rough, won, day, src = prices[k]
        for c, v in enumerate([k, u, gr, "어림" if rough else "표시 무게", won, f"=E{n}/C{n}*100", day, src], 1): p.cell(n, c, v)
        for c in (3, 5): p.cell(n, c).font = Font(color="0000FF"); p.cell(n, c).number_format = "#,##0"
        p.cell(n, 6).number_format = "#,##0"
    k = 2
    for r in rs:
        for n, a, name, gr, how in r["rows"]:
            sea = n in SEASON
            vals = [r["no"], r["name"], n, a, "(양념)" if sea else name or "(가격 없음)", None if gr is None else round(gr, 1), how if gr is not None or not sea else "", None, None]
            if not sea and name:
                vals[7] = f"=INDEX(가격표!$F$2:$F${len(used)+1},MATCH(E{k},가격표!$A$2:$A${len(used)+1},0))"
                vals[8] = f"=IF(F{k}=\"\",0,F{k}*H{k}/100)"
            for c, v in enumerate(vals, 1): d.cell(k, c, v)
            d.cell(k, 6).font = Font(color="0000FF")
            for c in (8, 9): d.cell(k, c).number_format = "#,##0"
            k += 1
    for n, r in enumerate(rs, 2):
        look = []
        if r["src"] == "식약처" and r["serv_note"].startswith("안"): look.append("인분 확인")
        if r["total"] > 700: look.append(f"1인분 {r['total']:.0f}g으로 많음")
        if r["total"] < 60: look.append(f"1인분 {r['total']:.0f}g으로 적음")
        if r["guess"]: look.append(f"g 어림 {r['guess']}개")
        if any("날짜 깨짐" in x[4] for x in r["rows"]): look.append("원문의 양이 날짜로 깨짐")
        if not r["tools"]: look.append("도구 못 찾음")
        vals = [r["no"], "먼저" if r["first"] else "나중", r["name"], "한 끼" if r["meal"] else "밑반찬", r["state"][2:], ", ".join(r["missing"]), r["serv_note"], r["min"] or None, ", ".join(r["tools"]),
            ", ".join(f"{a} {b.strip(' ()')}".strip() for a, b in ((x[0], x[1]) for x in r["rows"])), r["steps"], ", ".join(r["allergy"]) or "못 찾음", ", ".join(r["other"]), r["why"], ", ".join(r["hidden"]), ", ".join(r["unsure"]),
            None, None, None, None, None, "계산 불가" if r["nog"] or r["state"][0] == "3" else f"=SUMIFS('재료 상세'!$I$2:$I${k-1},'재료 상세'!$A$2:$A${k-1},A{n})", ", ".join(r["nog"]), ", ".join(look), f"{r['src']} {r['id']}"]
        for c, v in enumerate(vals, 1): ws.cell(n, c, v)
        ws.cell(n, 22).number_format = "#,##0"
    finish(ws, "D2"); finish(d, "C2"); finish(p, "B2")
    for n in range(2, len(rs) + 2):
        ws.row_dimensions[n].height = 150
        for c in range(17, 22): ws.cell(n, c).fill = INPUT
        for c in (15, 23):
            if ws.cell(n, c).value: ws.cell(n, c).fill = WARN
    for col, opts in (("R", "맞음,고침,모르겠음"), ("S", "맞음,고침,모르겠음"), ("T", "넣기,빼기,보류")):
        v = DataValidation(type="list", formula1=f'"{opts}"', allow_blank=True); ws.add_data_validation(v); v.add(f"{col}2:{col}{len(rs)+1}")
    wb.save(OUT)

if __name__ == "__main__":
    if OUT.exists() and "--force" not in sys.argv:
        sys.exit(f"{OUT.name} 이 이미 있습니다. 검수한 내용이 지워지지 않게 멈췄습니다. 다시 만들려면 --force")
    rs = pick(); write(rs)
    print(f"{OUT.name}: {len(rs)}개, 이름 중복 {len(rs) - len({re.sub(r'\\s', '', r['name']) for r in rs})}", dict(Counter(r["state"] for r in rs)), dict(Counter("한 끼" if r["meal"] else "밑반찬" for r in rs)), dict(Counter(r["src"] for r in rs)))
    print("g 모르는 재료가 있는 요리", sum(bool(r["nog"]) for r in rs), "| 조리법에만 알레르기 낱말", sum(bool(r["hidden"]) for r in rs), "| 알레르기 못 찾음", [r["name"] for r in rs if not r["allergy"]])
    if "-a" in sys.argv:  # 알레르기 규칙에 하나도 안 걸린 재료 이름을 모두 보여 준다
        print("안 걸린 재료:", ", ".join(sorted({n for r in rs for n, *_ in r["rows"] if not hits(APP, n) and not hits(OTHER, n)})))
    if "-v" in sys.argv:
        for r in rs: print(r["no"], "★" if r["first"] else " ", r["name"], "|", r["state"][:1], "끼" if r["meal"] else "찬", f"{r['total']:.0f}g", r["missing"], r["nog"], "숨음:", r["hidden"])
