"""검수표에서 고른 공공데이터 레시피를 시제품 자료(sample.json, nutrition.json)에 넣는다.

실행: python scripts/add_public_recipes.py <USDA SR Legacy csv zip>
      zip: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
- 요리마다 도구, 시간, 맛, 빠진 양념, 고친 문장은 아래 PICK 에 손으로 적었다. 원문과 다른 점은 여기서 볼 수 있다.
- R01~R15와 팀이 넣은 재료는 건드리지 않는다. 다시 돌리면 공공데이터 레시피만 새로 만든다.
"""
import csv, io, json, re, sys, zipfile
from fractions import Fraction
import count_priced_recipes as C
import make_recipe_review as M
import public_recipes_more as Q

SAMPLE, NUTRI = C.Y / "mvp/assets/sample.json", C.Y / "mvp/mobile/nutrition.json"
BJ, BS = "부전시장", "부산 전통시장"
# id: (이름, 구역, 파는 단위, g, KAMIS 품목, 품종 앞부분, 등급, 값에 곱할 비율, 조사한 곳, 알레르기, 종류, 가정, USDA 번호, 영양 설명)
K = {
 "eggplant": ("가지", "채소", "3개", 450, "가지", "", "상품", 1, BJ, [], "", "3개 무게를 450g으로 가정", 169228, ""),
 "green_chili": ("풋고추", "채소", "100g", 100, "풋고추", "풋고추", "상품", 1, BJ, [], "", "판매 단위는 조사 단위를 그대로 씀", 170497, ""),
 "red_chili": ("홍고추", "채소", "100g", 100, "붉은고추", "", "상품", 1, BJ, [], "", "판매 단위는 조사 단위를 그대로 씀", 170106, ""),
 "shishito": ("꽈리고추", "채소", "100g", 100, "풋고추", "꽈리", "상품", 1, BJ, [], "", "판매 단위는 조사 단위를 그대로 씀", 170497, "꽈리고추는 USDA의 풋고추 값을 대신 썼습니다."),
 "garlic": ("마늘", "채소", "100g", 100, "깐마늘(국산)", "", "상품", .1, BJ, [], "", "1kg 값을 10으로 나눔. 100g씩 판다고 가정", 169230, ""),
 "ginger": ("생강", "채소", "100g", 100, "생강", "", "상품", .1, BJ, [], "", "1kg 값을 10으로 나눔. 100g씩 판다고 가정", 169231, ""),
 "scallion": ("쪽파", "채소", "100g", 100, "파", "쪽파", "상품", .1, BJ, [], "", "1kg 값을 10으로 나눔. 100g씩 판다고 가정", 170005, ""),
 "carrot": ("당근", "채소", "1개", 200, "당근", "", "상품", .2, BJ, [], "", "1kg 값을 5로 나눔. 1개를 200g으로 가정", 170393, ""),
 "radish": ("무", "채소", "1개", 1500, "무", "월동", "상품", 1, BJ, [], "", "1개 무게를 1.5kg으로 가정", 168451, ""),
 "cucumber": ("오이", "채소", "1개", 200, "오이", "다다기", "상품", .1, BJ, [], "", "10개 값을 10으로 나눔. 1개를 200g으로 가정", 168409, ""),
 "spinach": ("시금치", "채소", "100g", 100, "시금치", "", "상품", 1, BJ, [], "", "판매 단위는 조사 단위를 그대로 씀", 168462, ""),
 "chives": ("부추", "채소", "100g", 100, "부추", "", "상품", 1, BJ, [], "", "판매 단위는 조사 단위를 그대로 씀", 169994, "부추는 USDA의 차이브 값을 대신 썼습니다."),
 "bell_pepper": ("피망", "채소", "100g", 100, "피망", "", "상품", 1, BJ, [], "", "판매 단위는 조사 단위를 그대로 씀", 170427, ""),
 "perilla": ("깻잎", "채소", "50g", 50, "깻잎", "", "상품", 1, BS, [], "", "판매 단위는 조사 단위를 그대로 씀", 172232, "깻잎은 USDA에 없어 바질 값을 대신 썼습니다."),
 "paprika": ("파프리카", "채소", "1개", 200, "파프리카", "", "상품", 1, BJ, [], "", "1개 무게를 200g으로 가정", 170108, ""),
 "soybean": ("흰콩", "두부·콩나물", "500g", 500, "콩", "흰 콩", "상품", 1, BS, ["대두"], "", "판매 단위는 조사 단위를 그대로 씀", 174270, ""),
 "broccoli": ("브로콜리", "채소", "1개", 300, "브로콜리", "", "상품", 1, BS, [], "", "1개 무게를 300g으로 가정", 170379, ""),
 "tomato": ("토마토", "채소", "500g", 500, "토마토", "", "상품", .5, BJ, ["토마토"], "", "1kg 값의 절반. 500g씩 판다고 가정", 170457, ""),
 "cherry_tomato": ("방울토마토", "채소", "500g", 500, "방울토마토", "", "상품", .5, BS, ["토마토"], "", "1kg 값의 절반. 500g씩 판다고 가정", 170457, "방울토마토는 USDA의 토마토 값을 대신 썼습니다."),
 "big_napa": ("배추", "채소", "1포기", 2500, "배추", "가을", "상품", 1, BJ, [], "", "1포기 무게를 2.5kg으로 가정", 169979, ""),
 "cutlass": ("갈치", "수산", "1마리(중)", 300, "갈치", "국산(냉장)", "中", 1, BJ, ["생선"], "생선", "1마리 무게를 300g으로 가정", 174192, "갈치는 USDA에 없어 민어류(croaker) 값을 대신 썼습니다. 실제보다 낮을 수 있습니다."),
 "croaker": ("조기", "수산", "1마리(중)", 100, "조기", "참조기(신선", "中", 1, BJ, ["생선"], "생선", "1마리 무게를 100g으로 가정", 174192, ""),
 "squid": ("오징어", "수산", "1마리(대)", 300, "물오징어", "연근해(냉동)", "大", 1, BJ, ["오징어"], "해산물", "1마리 무게를 300g으로 가정", 174223, ""),
 "anchovy": ("멸치", "수산", "100g", 100, "마른멸치", "", "대멸", 1, BJ, ["생선"], "생선", "국물용 큰 멸치 값", 174182, "마른 멸치 값이 없어 생멸치 값을 썼습니다. 실제보다 낮습니다."),
 "octopus": ("낙지", "수산", "100g", 100, "낙지", "", "-", 1, BS, ["오징어"], "해산물", "수입 냉동 낙지 값. 알레르기는 오징어와 함께 묶음", 174218, "낙지는 USDA의 문어 값을 대신 썼습니다."),
 "crab": ("꽃게", "수산", "500g", 500, "꽃게", "", "-", .5, BS, ["갑각류"], "해산물", "국산 냉동 1kg 값의 절반. 500g씩 판다고 가정", 174204, "꽃게는 껍질 무게가 들어 있어 실제보다 높습니다."),
 "clam": ("바지락", "수산", "500g", 500, "바지락", "", "-", .5, BS, ["조개류"], "해산물", "1kg 값의 절반. 500g씩 판다고 가정", 174214, "바지락은 껍데기 무게가 들어 있어 실제보다 높습니다."),
 "mussel": ("깐홍합", "수산", "100g", 100, "홍합", "깐홍합", "-", 1, BS, ["조개류"], "해산물", "판매 단위는 조사 단위를 그대로 씀", 174216, ""),
 "mussel_shell": ("홍합(껍데기째)", "수산", "500g", 500, "홍합", "안깐홍합", "-", .5, BS, ["조개류"], "해산물", "1kg 값의 절반. 500g씩 판다고 가정", 174216, "홍합은 껍데기 무게가 들어 있어 실제보다 높습니다."),
 "abalone": ("전복", "수산", "1마리", 50, "전복", "", "-", .2, BS, ["조개류"], "해산물", "5마리 값을 5로 나눔. 1마리를 50g으로 가정", 174212, "전복은 껍데기 무게가 들어 있어 실제보다 높습니다."),
 "kelp": ("다시마", "수산", "100g", 100, "건다시마", "", "-", 1, BS, [], "", "판매 단위는 조사 단위를 그대로 씀", 168457, "마른 다시마 값이 없어 생다시마 값을 썼습니다."),
 "seaweed": ("마른미역", "수산", "100g", 100, "마른미역", "", "-", 1, BS, [], "", "판매 단위는 조사 단위를 그대로 씀", 170496, "마른미역 값이 없어 생미역 값을 썼습니다."),
 "salted_shrimp": ("새우젓", "수산", "100g", 100, "새우젓", "", "-", .1, BS, ["갑각류"], "해산물", "1kg 값을 10으로 나눔. 100g씩 판다고 가정", 175179, "새우젓은 USDA의 생새우 값을 대신 썼습니다."),
 "lemon": ("레몬", "과일·가공식품", "1개", 120, "레몬", "", "상품", .1, BS, [], "", "10개 값을 10으로 나눔. 1개를 120g으로 가정", 167746, ""),
 "pear": ("배", "과일·가공식품", "1개", 600, "배", "", "상품", .1, BS, [], "", "10개 값을 10으로 나눔. 1개를 600g으로 가정", 168177, ""),
}
GLASS = 174258  # Noodles, chinese, cellophane
# 소비자원·aT 값: id: (이름, 구역, 단위, g, extra_prices 이름, 알레르기, 종류, USDA 번호, 영양 설명)
X = {
 "beef": ("소고기(설도)", "달걀·정육", "100g", 100, "쇠고기", ["소고기"], "소고기", 169519, ""),
 "milk": ("우유", "과일·가공식품", "1L", 1000, "우유", ["우유"], "", 172217, ""),
 "ham": ("햄", "과일·가공식품", "1개(300g)", 300, "햄", ["돼지고기", "닭고기", "달걀", "우유", "밀", "대두"], "돼지고기", 173864, ""),
 "tuna": ("참치캔", "과일·가공식품", "1캔(150g)", 150, "참치", ["생선", "대두"], "생선", 173708, ""),
 "crabstick": ("게맛살", "과일·가공식품", "1봉(300g)", 300, "게맛살", ["생선", "갑각류", "달걀", "밀", "대두"], "생선", 174203, ""),
 "fishcake": ("어묵", "과일·가공식품", "1봉(400g)", 400, "어묵", ["생선", "갑각류", "달걀", "밀", "대두"], "생선", 173702, "어묵은 USDA의 생선 살(surimi) 값을 대신 써서 실제보다 낮습니다."),
 "kimchi": ("김치", "과일·가공식품", "1.9kg", 1900, "김치", ["갑각류", "생선"], "해산물", 170392, ""),
 "glass_noodle": ("당면", "과일·가공식품", "300g", 300, "당면", [], "", GLASS, ""),
 "button_m": ("양송이버섯", "채소", "100g", 100, "양송이버섯", [], "", 169251, ""),
}
SEA = {"pepper": ("후추", []), "sesame_seed": ("깨소금", ["참깨"]), "rice_wine": ("맛술·청주", ["밀"]), "syrup": ("물엿·매실청", []), "flour": ("밀가루", ["밀"]), "starch": ("전분", []),
       "perilla_oil": ("들기름", []), "olive_oil": ("올리브유", []), "ketchup": ("케첩", ["토마토"]), "butter": ("버터", ["우유"])}
SEA_ID = {"쌀": "rice", "식용유": "oil", "간장": "soy", "소금": "salt", "설탕": "sugar", "고춧가루": "chili", "된장": "doenjang", "고추장": "gochujang", "참기름": "sesame", "후추": "pepper",
          "깨": "sesame_seed", "맛술": "rice_wine", "물엿": "syrup", "밀가루": "flour", "전분": "starch", "들기름": "perilla_oil", "올리브유": "olive_oil", "케첩": "ketchup", "버터": "butter"}
ING_ID = {"소고기": "beef", "쇠고기": "beef", "참치": "tuna", "미역": "seaweed", "배추": "big_napa", "홍합": "mussel", "콩": "soybean"}
PAN, POT, STEAM, MIX = "프라이팬", "냄비", "찜기", "믹서"
# 원문 이름: 스타일, 맛, 도구, 시간, 시간이 추정인가, 밥, {옵션}
#   add=조리법에만 나온 양념  g=고친 1인분 g  sub=고친 문장  name=새 이름  tail=끊긴 끝 문장  id=재료 바꿈
PICK = {
 "가지된장찜": ("찜", "구수", POT, 30, 0, 1, dict(add=["oil"])),
 "가지볶음": ("볶음", "매콤", PAN, 15, 1, 1, {}),
 "갈치고추장구이": ("구이", "매콤", PAN, 25, 1, 1, {}),
 "갈치구이": ("구이", "담백", PAN, 15, 0, 1, dict(add=["oil"], sub=[("밀가루를 묻혀 굽는다", "밀가루를 묻히고, 기름을 두른 팬에서 앞뒤로 굽는다"), ("한 조작", "한 조각")])),
 "갈치무조림": ("조림", "매콤", POT, 40, 0, 1, {}),
 "갈치조림": ("조림", "매콤", POT, 30, 0, 1, dict(sub=[("양념장을 뿌려", "양념장과 물을 조금 부어")])),
 "감자느타리버섯국": ("국물", "담백", POT, 25, 1, 1, {}),
 "감자조림": ("조림", "짭짤", POT, 40, 0, 1, dict(sub=[("멸치를 넣고", "멸치와 꽈리고추를 넣고")])),
 "고등어김치조림": ("조림", "매콤", POT, 20, 0, 1, {}),
 "김치볶음밥": ("볶음", "짭짤", PAN, 20, 0, 1, {}),
 "김치수제비": ("국물", "매콤", POT, 40, 0, 0, dict(flour=100)),
 "꽃게살국": ("국물", "구수", POT, 30, 1, 1, {}),
 "낙지볶음": ("볶음", "매콤", f"{PAN}, {POT}", 30, 0, 1, dict(add=["oil"])),
 "낙지브로콜리볶음": ("볶음", "담백", PAN, 20, 1, 1, {}),
 "된장시금치옹심이": ("국물", "구수", POT, 60, 1, 0, dict(flour=30, sub=[("시금치 는 데 친 후", "시금치는 데친 후"), ("해감을 시켜준다", "30분 넘게 해감한다")])),
 "두부국": ("국물", "매콤", POT, 40, 0, 1, dict(sub=[("육수를 부어", "물을 부어"), ("국간장이나 소금", "간장이나 소금")])),
 "두부두루치기": ("볶음", "매콤", f"{PAN}, {POT}", 20, 0, 1, dict(add=["oil", "sugar", "pepper", "starch"], sub=[("물 1/2컵", "물 1/4컵")])),
 "두부오믈렛": ("구이", "담백", PAN, 30, 0, 0, dict(add=["oil"])),
 "두부탕": ("국물", "담백", POT, 30, 0, 1, {}),
 "무맑은국": ("국물", "담백", POT, 30, 0, 1, dict(sub=[("다진 마늘 1작은술과 국간장 1큰술, 후춧가루 약간으로", "다진 마늘과 국간장, 후춧가루로"), ("물 5컵을", "물을")])),
 "미역국": ("국물", "담백", POT, 30, 0, 1, dict(g={"미역": 5})),
 "미역냉국": ("국물", "담백", POT, 30, 0, 1, dict(g={"미역": 5})),
 "미역수제비": ("국물", "담백", POT, 70, 1, 0, dict(flour=50, sub=[("물 5컵", "물 2컵 반")])),
 "부추전": ("구이", "담백", PAN, 30, 0, 0, dict(add=["oil"], flour=75)),
 "불고기": ("구이", "짭짤", PAN, 50, 1, 1, dict(add=["oil"], sub=[("뜨겁게 달군 석쇠에 올려", "뜨겁게 달군 프라이팬에 올려")])),
 "쇠고기양송이볶음": ("볶음", "짭짤", PAN, 40, 0, 1, dict(name="소고기 양송이볶음")),
 "시금치계란말이": ("구이", "담백", f"{PAN}, {POT}", 30, 0, 1, dict(name="시금치 달걀말이", sub=[("베르톨리 엑스트라 라이트 올리브오일", "올리브유")])),
 "어묵볶음": ("볶음", "매콤", POT, 30, 0, 1, dict(name="어묵 김치볶음", sub=[("식용유 1큰술, 고춧가루 1/2큰술을", "고춧가루 절반을"), ("간장 1/4큰술, 설탕 1/2큰술, 참기름 약간, 깨소금 약간 등을", "간장, 설탕, 참기름, 깨소금과 남은 고춧가루를")])),
 "오믈렛": ("구이", "담백", PAN, 20, 0, 0, dict(sub=[("계란은 1인분에 2개씩해서 1인분씩 만든다. 계란을 잘 풀어서 소금 1/6작은술과 후춧가루를 잘 섞은 후 우유 1큰술을", "계란 2개를 잘 풀어 소금과 후춧가루를 섞은 후 우유를"), ("버터 1/2큰술을", "버터를")])),
 "오징어볶음과소면": ("볶음", "매콤", PAN, 30, 0, 1, dict(name="오징어볶음", add=["oil"], sub=[("청고추, 홍고추는", "홍고추는"), ("통깨를", "깨소금을")])),
 "전복리조또": ("덮밥", "담백", POT, 60, 1, 1, dict(sub=[("당근. 양파 . 양송이는", "당근, 양파, 양송이는"), ("전복에 버터를 두르고 굽는다", "전복은 냄비에 버터를 두르고 구워 덜어 둔다")])),
 "조기매운탕": ("국물", "매콤", POT, 30, 0, 1, dict(sub=[("물 4컵을", "물을")])),
 "찬밥전": ("구이", "담백", PAN, 20, 0, 1, dict(serv=1, sub=[("청, 홍고추는", "풋고추는"), ("청, 홍고추,", "풋고추,")])),
 "참치김치찌개": ("국물", "매콤", POT, 30, 0, 1, dict(tail="두부, 팽이버섯, 대파, 고추, 고춧가루를 넣고 한소끔 더 끓인 뒤 소금으로 간한다.")),
 "콩나물부추볶음": ("볶음", "담백", f"{PAN}, {POT}", 20, 1, 1, dict(sub=[("마지막에 부추를 넣고", "마지막에 부추를 넣고 살짝 더 볶는다.")])),
 "호박두부찌개": ("국물", "짭짤", POT, 30, 0, 1, dict(name="애호박 두부찌개")),
 "홍합 배춧국": ("국물", "담백", POT, 20, 1, 1, dict(id={"홍합": "mussel_shell"})),
 "홍합미역국": ("국물", "담백", POT, 20, 0, 1, dict(g={"미역": 4}, sub=[("끓는물 3컵", "끓는 물 3/4컵")])),
 "홍합탕": ("국물", "담백", POT, 40, 0, 1, dict(id={"홍합": "mussel_shell"}, sub=[("분량의 물과 홍합을 넣고", "홍합과, 홍합이 잠길 만큼의 물을 넣고")])),
 "고등어양념구이": ("구이", "매콤", PAN, 30, 0, 1, dict(add=["oil"], prep="재우는 12시간은 따로", sub=[("석쇠에 굽는다", "기름을 두른 프라이팬에 굽는다")])),
 "깻잎애호박찜": ("찜", "짭짤", STEAM, 20, 1, 1, dict(serv=2, sub=[("?번을 칼집낸", "⑤에서 섞은 것을 칼집낸"), ("찜통 에서", "찜통에서"), ("저 염간장소스", "저염간장소스")])),
 "닭순대": ("찜", "담백", STEAM, 40, 1, 1, dict(sub=[("?번을", "⑤에서 섞은 것을")])),
 "된장국": ("국물", "구수", f"{PAN}, {POT}, {MIX}", 30, 1, 1, {}),
 "삼겹살깻잎전": ("구이", "담백", f"{STEAM}, {PAN}", 70, 1, 1, dict(name="돼지고기 깻잎전", note="삼겹살을 앞다리살로 바꿈", sub=[("삼겹살에 소금", "덩어리 돼지고기에 소금"), ("삼겹살 썬 것", "돼지고기 썬 것")])),
 "새우완자찜": ("찜", "담백", f"{STEAM}, {POT}", 40, 1, 1, {}),
 "양배추 고기말이": ("찜", "담백", f"{STEAM}, {POT}", 40, 1, 1, dict(sub=[("?을 넣고", "③에서 섞은 것을 넣고"), ("돼지고기 등심은", "돼지고기는"), ("다진 등심에", "다진 돼지고기에")])),
 "완자김치찌개": ("국물", "매콤", f"{STEAM}, {POT}", 50, 1, 1, {}),
 "콩비지찌개": ("국물", "구수", f"{POT}, {MIX}", 30, 0, 1, dict(prep="콩을 하룻밤 불리는 시간은 따로", sub=[("물 3컵", "물 3/4컵"), ("간장 3큰술에", "간장에")])),
}
FIRST = len(PICK)  # R16~R63. 뒤에 더한 요리는 public_recipes_more.py 에 있다
assert not (set(K) | set(X)) & (set(Q.K) | set(Q.X)) and not set(PICK) & set(Q.PICK)
K.update(Q.K); X.update(Q.X); PICK.update(Q.PICK); ING_ID.update(Q.ING_ID)
SEA.update({k: v for k, v in Q.SEA.items()}); SEA_ID.update(Q.SEA_ID)
LEVEL = {"초보환영": "처음", "보통": "가끔", "어려움": "자주"}

def spoon(amount, serv):
    """'4큰술', 4인분 → '1큰술'. g은 그대로 나눈다."""
    a = amount.strip(" ()").replace("한큰술", "1큰술")
    m = re.search(M.NUM + r"\s*([가-힣A-Za-z]*)", a)
    n = M.number(m[1]) if m else None
    if n is None: return "약간"
    n, u = n / serv, {"T": "큰술", "t": "작은술", "Ts": "큰술", "ts": "작은술", "m": "ml"}.get(m[2], m[2])
    if u.lower() in ("g", "ml") and n < 0.05: return "약간"
    if u.lower() in ("g", "ml"): return f"{n:.1f}".rstrip("0").rstrip(".") + u
    if u == "컵" and n < 0.2: n, u = n * 200 / 15, "큰술"  # 1컵 200ml, 1큰술 15ml
    if u == "큰술" and n < 0.5: n, u = n * 3, "작은술"
    f = Fraction(round(n * 4), 4) if n >= 0.2 else Fraction(0)
    if not f: return "약간"
    whole, rest = f.numerator // f.denominator, f - f.numerator // f.denominator
    return (f"{whole}과 {rest}" if whole and rest else str(rest if rest else whole)) + u

def shift(s):  # 양념 단계를 앞에 하나 넣으므로 ①을 ②로 민다
    return re.sub("[①-⑲]", lambda m: chr(ord(m[0]) + 1), s)

def circled(text):
    """식약처 조리법의 '3번을', '2, 3을' 같은 단계 번호를 ③으로 바꾼다. '2번 튀긴다'는 횟수라 그대로 둔다."""
    ring = lambda n: chr(ord("①") + int(n) - 1)
    text = re.sub(r"(?<![\d.,/~%])([1-9]), ?([1-9])(?=[를을와과])", lambda m: ring(m[1]) + ", " + ring(m[2]), text)
    return re.sub(r"(?<![\d.,/~%])([1-9])(?:번)?(?=(?:에|를|을|의|와|과|가|이) )", lambda m: ring(m[1]), text)

def josa(text):
    """단계 번호를 하나씩 밀면 '①을'이 '②을'이 되므로 조사를 번호 읽는 소리에 맞춘다."""
    def fix(m):
        end = (ord(m[1]) - ord("①") + 1) % 10 in (1, 3, 6, 7, 8, 0)
        return m[1] + {"을": "을를", "를": "을를", "이": "이가", "가": "이가", "과": "과와", "와": "과와"}[m[2]][0 if end else 1]
    return re.sub("([①-⑲])([을를이가과와])(?= )", fix, text)

def scale(text, serv):
    """조리법에 남은 여러 인분의 컵·큰술 양을 1인분으로 바꾼다."""
    return re.sub(M.NUM + r"\s*(컵|큰술|작은술)", lambda m: spoon(m[0], serv), text)

def price_rows():
    rows, out = list(csv.DictReader((C.Y / "data/kamis_busan_2026-12-24.csv").open(encoding="utf-8-sig"))), []
    num = lambda v, k: int(round(float(v) * k)) if v else None
    for i, (name, zone, pack, g, item, kind, grade, k, where, al, sort, note, *_x) in K.items():
        r = next(r for r in rows if r["품목"] == item and r["품종_단위"].startswith(kind) and r["등급"] == grade and r["부산전통시장_1224"])
        src, org = ("aT 부전시장 소매가 (2026-12-24)", BJ) if where == BJ else ("KAMIS 부산 전통시장 소매가 (2026-12-24)", BS)
        out.append(dict(ingredient_id=i, name=name, zone=zone, pack_label=pack, pack_g=g, price=num(r["부산전통시장_1224"], k), mart_price=num(r["부산대형유통_1224"], k), prev_price=num(r["부산전통시장_1217"], k),
                        source=src, origin=org, price_date="2026-12-24", allergens=al, kind=sort, assumption=note, stall="[현장조사 필요]"))
    AT_NAMES = ("쇠고기", "돼지갈비", "표고버섯", "단호박")
    extra = {r["재료"]: r for r in csv.DictReader(C.extra_file.open(encoding="utf-8-sig"))}
    for i, (name, zone, pack, g, key, al, sort, *_x) in X.items():
        r = extra[key]; d = r["조사일"]; day = f"{d[:4]}-{d[4:6]}-{d[6:]}"; assert int(r["무게_g"]) == g, key
        src = f"aT 부산 소매가, {r['상품']} ({day})" if key in AT_NAMES else f"한국소비자원 {r['지역']} 판매점, {r['상품']} ({day})"
        out.append(dict(ingredient_id=i, name=name, zone=zone, pack_label=pack, pack_g=g, price=int(r["가격_원"]), mart_price=None, prev_price=None, source=src,
                        origin="부산 평균" if key in ("쇠고기", "돼지갈비") else "부산 친환경 전문점" if key in AT_NAMES else f"{r['지역']} 판매점", price_date=day, allergens=al, kind=sort, assumption="시장값 아님. " + ("국내산 설도 1등급" if key == "쇠고기" else r["상품"] + (" 값이라 일반 상품보다 비쌀 수 있음" if "친환경" in r["상품"] else "") if key in AT_NAMES else "상표 제품 하나의 값" + (". 알레르기는 흔히 쓰는 원료로 넓게 잡은 것이라 포장 표시를 꼭 확인" if al else "")), stall="[현장조사 필요]"))
    return out

def main():
    d = json.loads(SAMPLE.read_text(encoding="utf-8"))
    old_ing = [i for i in d["ingredients"] if i["ingredient_id"] not in {**K, **X}]
    old_sea = [s for s in d["seasonings"] if s["seasoning_id"] not in SEA]
    old_rec = [r for r in d["recipes"] if "source" not in r]
    new_ing = price_rows()
    by_name = {**{i["name"]: i["ingredient_id"] for i in new_ing}, **{{"돼지 앞다리살": "돼지고기"}.get(i["name"], i["name"]): i["ingredient_id"] for i in old_ing}, **ING_ID}
    book, used_i, used_s = [], set(), set()
    found = {r["name"].strip(): r for r in M.load()}
    for n, (title, (style, taste, tool, mins, guess, rice, o)) in enumerate(PICK.items(), 16):
        r = found[title]; serv = o.get("serv", r["serv"]); more = n >= 16 + FIRST; mins = mins or r["min"]; assert mins, title; swap = o.get("swap", {})
        grams, sea, line = {}, (["rice"] if rice else []), []
        for raw, amount in r["parts"]:
            if raw in swap and swap[raw] is None: continue
            canon = swap.get(raw) or C.wide.get(raw, raw); label = swap.get(raw, raw)
            if canon == "물" or canon in SEA_ID or canon == "쌀":
                if canon == "물": line.append(f"물 {spoon(amount, serv)}"); continue
                if canon == "쌀" and title != "전복리조또" and not o.get("raw"): continue  # 밥은 한 공기로 본다
                if SEA_ID[canon] not in sea: sea.append(SEA_ID[canon])
                line.append(f"{label} {spoon(amount, serv)}")
            else:
                i = o.get("id", {}).get(canon) or by_name[canon]
                if more and canon in o.get("g", {}): grams[i] = o["g"][canon]; continue
                g, how = M.to_grams(canon, amount); assert g is not None, (title, raw, amount)
                grams[i] = grams.get(i, 0) + (o["g"][canon] if canon in o.get("g", {}) else g / serv)
        grams.update(o.get("more", {}))
        for s in o.get("add", []):
            if s not in sea: sea.append(s); line.append(f"{({**{x['seasoning_id']: x['name'] for x in old_sea}, **{k: v[0] for k, v in SEA.items()}})[s]} 약간")
        steps = [re.sub(r"^\d+\. ", "", s) for s in r["steps"].split("\n")]
        text = "\n".join(steps)
        for a, b in o.get("sub", []):
            assert a in text, (title, a); text = text.replace(a, b)
        if more:
            text = scale(text, serv) if serv > 1 else text
            text = circled(text) if r["src"] == "식약처" else text
        steps = [re.sub(r"\s+", " ", shift(s)).strip() for s in text.split("\n") if s.strip()] + ([o["tail"]] if "tail" in o else [])
        steps = [josa(s) for s in steps]
        steps = [s if s.endswith((".", "다")) else s + "." for s in steps]
        # 1인분이 아닌 양이 조리법에 남아 있으면 멈춘다
        if serv > 1 and not more:
            left = re.findall(r"\d[\d/]*\s*(?:컵|큰술|작은술)", " ".join(steps)); allow = {"물 1/4컵", "물 2컵", "물 3/4컵"}
            assert all(any(x in a for a in allow) for x in left), (title, left)
        assert "?" not in text, title
        used_i |= set(grams); used_s |= set(sea)
        rec = dict(recipe_id=f"R{n:02d}", name=o.get("name", title), style=style, taste=taste, tool=tool, minutes=mins, level=LEVEL.get(r["level"], "가끔"), servings=1,
                   ingredients=[dict(ingredient_id=i, grams=max(1, round(g))) for i, g in grams.items()], seasonings=sea,
                   steps=[f"양념을 준비한다(1인분): {', '.join(line)}."] + steps if line else steps,
                   review=", ".join(["공공데이터 레시피", "팀이 만들어 보기 전"] + (["시간·인분은 추정"] if r["src"] != "농정원" else ["시간은 추정"] if guess else ["인분은 추정"] if "serv" in o else []) + [o[k] for k in ("prep", "note") if k in o] + ([Q.MADE] if more and "tail" in o else [])), source=f"{'농정원 레시피' if r['src'] == '농정원' else '식약처 조리식품 레시피 DB'} {r['id']}: {title}")
        if "flour" in o: rec["flour_g"] = o["flour"]
        book.append(rec)
    idle = set(K) | set(X); idle -= used_i; assert not idle, f"안 쓰는 재료: {idle}"
    d["ingredients"] = old_ing + new_ing
    d["seasonings"] = old_sea + [dict(seasoning_id=k, name=v[0], allergens=v[1], **({"kind": v[2]} if len(v) > 2 and v[2] else {})) for k, v in SEA.items() if k in used_s]
    d["recipes"] = old_rec + book
    SAMPLE.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")

    z = zipfile.ZipFile(sys.argv[1]); base = next(x for x in z.namelist() if x.endswith("food_nutrient.csv")).rsplit("/", 1)[0]
    want = {**{i: (v[12], v[13]) for i, v in K.items()}, **{i: (v[7], v[8]) for i, v in X.items()}, "flour": (169761, "")}
    names = {r["fdc_id"]: r["description"] for r in csv.DictReader(io.TextIOWrapper(z.open(f"{base}/food.csv"), encoding="utf-8"))}
    print("; ".join(f"{i}={names[str(v[0])][:45]}" for i, v in want.items()))
    ids, vals = {str(v[0]) for v in want.values()}, {}
    for r in csv.DictReader(io.TextIOWrapper(z.open(f"{base}/food_nutrient.csv"), encoding="utf-8")):
        k = {"1008": "kcal", "1003": "protein", "1005": "carbs", "1004": "fat"}.get(r["nutrient_id"])
        if k and r["fdc_id"] in ids: vals.setdefault(r["fdc_id"], {})[k] = round(float(r["amount"]), 2)
    nut = json.loads(NUTRI.read_text(encoding="utf-8"))
    for i, (fid, note) in want.items():
        v = vals[str(fid)]; nut["foods"][i] = dict(fdc_id=fid, **{k: (int(v[k]) if k == "kcal" else v[k]) for k in ("kcal", "protein", "carbs", "fat")}, **({"note": note} if note else {}))
    NUTRI.write_text(json.dumps(nut, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    print(f"레시피 {len(d['recipes'])}, 재료 {len(d['ingredients'])}, 양념 {len(d['seasonings'])}, 30분 이하 {sum(r['minutes'] <= 30 for r in d['recipes'])}")

if __name__ == "__main__":
    main()
