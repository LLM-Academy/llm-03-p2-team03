"""레시피마다 Gemini로 요리 이미지를 만든다.

- 레시피: yujin/mvp/assets/sample.json(R) + yujin/mvp/mobile/extra.json(S·N·E)
- 프롬프트: scripts/image_prompt.txt (팀이 만든 프롬프트를 그대로 붙여 넣는다)
  안에 {name} {ingredients} {seasonings} {steps} {tool} {style} {taste} 를 쓰면 레시피 값으로 바뀐다.
  아무 자리표시도 없으면 프롬프트 끝에 "메뉴/재료"를 덧붙인다.
- 키: 저장소 루트 .env 의 GEMINI_API_KEY (값은 채팅·코드에 적지 않는다)
- 결과: 원본 PNG는 raw/ai_photos/ (깃 제외), 앱용 640px JPG는 yujin/mvp/mobile/photos/ai/
  이미 있는 이미지는 건너뛴다(--force 로 다시 만들기).

예)
  python scripts/gen_recipe_images.py --dry-run --only R01      # 프롬프트만 확인, API 호출 없음
  python scripts/gen_recipe_images.py --only R01,R02,S01         # 몇 개만 시험
  python scripts/gen_recipe_images.py                            # 전부
"""
import argparse
import hashlib
import io
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MVP = ROOT / "yujin" / "mvp"
PROMPT_FILE = ROOT / "scripts" / "image_prompt.txt"
RAW_DIR = ROOT / "raw" / "ai_photos"
OUT_DIR = MVP / "mobile" / "photos" / "ai"
MANIFEST = OUT_DIR / "manifest.json"
DEFAULT_MODEL = "gemini-2.5-flash-image"
APP_SIZE = 640


def load_env():
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def load_recipes():
    sample = json.loads((MVP / "assets" / "sample.json").read_text(encoding="utf-8"))
    extra = json.loads((MVP / "mobile" / "extra.json").read_text(encoding="utf-8"))
    names = {i["ingredient_id"]: i["name"] for i in sample["ingredients"] + extra["ingredients"]}
    names.update({s["seasoning_id"]: s["name"] for s in sample["seasonings"]})
    recipes = sample["recipes"] + extra["desserts"] + extra["nights"] + extra["easy"]
    for r in recipes:
        r["_ingredients"] = ", ".join(names.get(i["ingredient_id"], i["ingredient_id"]) for i in r["ingredients"])
        r["_seasonings"] = ", ".join(names.get(s, s) for s in r.get("seasonings", []))
    return recipes


# 재료 ID 중 영어로 그대로 읽히지 않는 것
EN = {
    "leek": "Korean green onion", "oyster_m": "oyster mushroom", "king_oyster": "king oyster mushroom",
    "button_m": "button mushroom", "enoki": "enoki mushroom", "sprout": "bean sprouts", "napa": "napa cabbage",
    "big_napa": "napa cabbage", "eolgari": "young napa cabbage", "cutlass": "cutlassfish", "croaker": "yellow croaker",
    "salted_shrimp": "salted shrimp", "sticky_rice": "glutinous rice", "minari": "water dropwort",
    "perilla": "perilla leaves", "mandu": "Korean dumplings", "green_chili": "green chili", "red_chili": "red chili",
    "shishito": "shishito peppers", "radish": "Korean radish", "kelp": "kelp", "laver": "laver seaweed",
    "glass_noodle": "glass noodles", "pork_rib": "pork ribs", "cockle": "cockles", "mussel_shell": "mussels",
    "pollack": "dried pollack", "crabstick": "crab sticks", "fishcake": "fish cake", "somen": "thin wheat noodles",
    "ramen": "instant ramen noodles", "spam": "canned ham", "vienna": "mini sausages", "curry": "curry",
    "kabocha": "kabocha squash", "soybean": "soybeans", "mung_bean": "mung beans", "persimmon": "persimmon",
}

# 요리 종류(style)별 그릇. 레시피마다 바꾸려면 VESSEL_BY_ID에 적는다.
VESSEL = {
    "국물": "a ceramic Korean soup bowl",
    "볶음": "a round shallow ceramic plate",
    "구이": "a flat oval ceramic plate",
    "무침": "a small round side-dish bowl",
    "덮밥": "a wide rice bowl",
    "조림": "a small shallow ceramic bowl",
    "찜": "a deep earthenware dish",
}
VESSEL_DEFAULT = "a small round dessert plate"
VESSEL_BY_ID = {"S11": "a tall clear glass", "S12": "a tall clear glass"}  # 딸기우유, 바나나우유


def dish_description(r):
    ings = ", ".join(EN.get(i["ingredient_id"], i["ingredient_id"].replace("_", " ")) for i in r["ingredients"])
    return f"A Korean home-cooked dish \"{r['name']}\" made with {ings}"


def build_prompt(template, r):
    values = {
        "{DISH_DESCRIPTION}": dish_description(r),
        "{VESSEL_DESCRIPTION}": VESSEL_BY_ID.get(r["recipe_id"], VESSEL.get(r.get("style"), VESSEL_DEFAULT)),
        "{name}": r["name"],
        "{ingredients}": r["_ingredients"],
        "{seasonings}": r["_seasonings"],
        "{steps}": " ".join(r.get("steps", [])),
        "{tool}": r.get("tool", ""),
        "{style}": r.get("style", ""),
        "{taste}": r.get("taste", ""),
    }
    if not any(k in template for k in values):
        return f"{template.rstrip()}\n\n메뉴: {r['name']}\n주재료: {r['_ingredients']}"
    for k, v in values.items():
        template = template.replace(k, v)
    return template


def save_image(rid, data):
    from PIL import Image

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (RAW_DIR / f"{rid}.png").write_bytes(data)
    img = Image.open(io.BytesIO(data)).convert("RGB")
    img.thumbnail((APP_SIZE, APP_SIZE))
    img.save(OUT_DIR / f"{rid}.jpg", "JPEG", quality=85, optimize=True)


def generate(client, model, prompt, retries=4):
    from google.genai import types

    for attempt in range(retries):
        try:
            res = client.models.generate_content(
                model=model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE"],
                    image_config=types.ImageConfig(aspect_ratio="3:4"),
                ),
            )
            for cand in res.candidates or []:
                for part in (cand.content.parts if cand.content else []) or []:
                    if part.inline_data and part.inline_data.data:
                        return part.inline_data.data
            reason = res.candidates[0].finish_reason if res.candidates else res.prompt_feedback
            raise RuntimeError(f"이미지가 없는 응답 ({reason})")
        except Exception as e:  # 429·503은 기다렸다 다시
            msg = str(e)
            if "exceeded your current quota" in msg:  # 결제·등급 문제라 기다려도 안 풀린다
                sys.exit("할당량 없음: 이 키의 프로젝트에 결제를 설정해야 이미지 모델을 쓸 수 있습니다.")
            if "402" in msg or "prepayment credits" in msg:
                sys.exit("선불 잔액 없음: AI Studio(aistudio.google.com/projects)에서 이 프로젝트에 선불 금액을 충전해야 합니다.")
            if attempt < retries - 1 and any(c in msg for c in ("429", "503", "RESOURCE_EXHAUSTED", "UNAVAILABLE")):
                wait = 20 * (attempt + 1)
                print(f"    잠시 막힘, {wait}초 뒤 다시: {msg[:80]}")
                time.sleep(wait)
                continue
            raise


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", help="만들 레시피 ID, 쉼표로 구분 (예: R01,S03)")
    ap.add_argument("--limit", type=int, help="앞에서부터 N개만")
    ap.add_argument("--force", action="store_true", help="이미 있어도 다시 만든다")
    ap.add_argument("--dry-run", action="store_true", help="프롬프트만 출력, API 호출 안 함")
    ap.add_argument("--model", default=os.environ.get("GEMINI_IMAGE_MODEL", DEFAULT_MODEL))
    ap.add_argument("--sleep", type=float, default=2.0, help="호출 사이 쉬는 초")
    ap.add_argument("--list-models", action="store_true", help="쓸 수 있는 이미지 모델 이름 보기")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    load_env()

    if not PROMPT_FILE.exists() or not PROMPT_FILE.read_text(encoding="utf-8").strip():
        sys.exit(f"프롬프트가 비어 있습니다: {PROMPT_FILE}")
    # '#'으로 시작하는 줄은 안내문이라 Gemini에 보내지 않는다
    template = "\n".join(l for l in PROMPT_FILE.read_text(encoding="utf-8").splitlines() if not l.startswith("#")).strip()
    if not template:
        sys.exit(f"프롬프트를 아직 넣지 않았습니다: {PROMPT_FILE}")

    recipes = load_recipes()
    if args.only:
        want = {x.strip() for x in args.only.split(",")}
        recipes = [r for r in recipes if r["recipe_id"] in want]
    if not args.force:
        recipes = [r for r in recipes if not (OUT_DIR / f"{r['recipe_id']}.jpg").exists()]
    if args.limit:
        recipes = recipes[: args.limit]

    if args.dry_run:
        for r in recipes:
            print(f"=== {r['recipe_id']} {r['name']}\n{build_prompt(template, r)}\n")
        print(f"{len(recipes)}개 (API 호출 안 함)")
        return

    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        sys.exit("GEMINI_API_KEY 가 .env 에 없습니다.")
    from google import genai

    client = genai.Client(api_key=key)
    if args.list_models:
        for m in client.models.list():
            if "image" in m.name:
                print(m.name)
        return

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    print(f"{len(recipes)}개 만들기 시작 (모델 {args.model})")
    ok, failed = 0, []
    for n, r in enumerate(recipes, 1):
        rid, prompt = r["recipe_id"], build_prompt(template, r)
        print(f"[{n}/{len(recipes)}] {rid} {r['name']}")
        try:
            save_image(rid, generate(client, args.model, prompt))
            manifest[rid] = {
                "file": f"ai/{rid}.jpg",
                "name": r["name"],
                "model": args.model,
                "prompt_sha": hashlib.sha256(prompt.encode()).hexdigest()[:12],
                "made": datetime.now().strftime("%Y-%m-%d"),
            }
            MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
            ok += 1
        except Exception as e:
            print(f"    실패: {str(e)[:200]}")
            failed.append(rid)
        time.sleep(args.sleep)

    print(f"\n완료 {ok}개, 실패 {len(failed)}개")
    if failed:
        print("다시 돌리면 실패한 것만 이어서 만듭니다: " + ",".join(failed))


if __name__ == "__main__":
    main()
