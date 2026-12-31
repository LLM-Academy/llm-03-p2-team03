"""Gemini 앱(웹)에서 손으로 만든 이미지를 앱에 넣는 도구. API·결제 없이 쓴다.

1) 복사 페이지 만들기
   python scripts/gemini_manual.py page
   → raw/gemini_prompts.html 이 열린다. 아직 이미지가 없는 메뉴만, 순서대로 나온다.
     [복사] → Gemini에 붙여넣기 → 이미지 다운로드. 반드시 페이지 순서대로 한다.

2) 내려받은 이미지 가져오기
   python scripts/gemini_manual.py import            # 무엇을 어느 메뉴로 넣을지 미리보기만
   python scripts/gemini_manual.py import --yes      # 실제로 넣기
   → 다운로드 폴더의 Gemini 이미지를 내려받은 시간 순서대로, 이미지 없는 메뉴에 차례로 붙인다.
     아래쪽 --crop 비율만큼 잘라 오른쪽 아래 Gemini 별 표시를 없앤다. 원본은 raw/ai_photos/ 에 남긴다.

3) 팀원과 나눠 만들기
   python scripts/gemini_manual.py pack --people 3 --done R01,R02   # yujin/image-prompts/ 에 사람별 복사 페이지
   python scripts/gemini_manual.py import --part 2 --from 받은폴더    # 팀원 2가 보낸 이미지를 그 몫의 메뉴에 차례로
"""
import argparse
import html
import json
import re
import sys
import webbrowser
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gen_recipe_images import MANIFEST, OUT_DIR, PROMPT_FILE, RAW_DIR, ROOT, APP_SIZE, build_prompt, load_recipes  # noqa: E402

STATE = ROOT / "raw" / "gemini_import.json"  # 이미 가져온 다운로드 파일 목록
PAGE = ROOT / "raw" / "gemini_prompts.html"
APP_LIST = OUT_DIR.parent.parent / "photos-ai.js"  # yujin/mvp/mobile/photos-ai.js
PACK_DIR = ROOT / "yujin" / "image-prompts"
PARTS = PACK_DIR / "parts.json"
PATTERNS = ("Gemini_Generated_Image_*", "gemini_generated_image_*", "[RSNE][0-9][0-9][0-9]_*")
NAMED = re.compile(r"^(?:gemini_generated_image_)?([RSNE])(\d{2,3})(?:_.+)?\.(?:png|jpe?g|webp)$", re.IGNORECASE)


def file_id(name):
    """파일 이름에 적힌 메뉴 번호. R093_배추속댓국.png → R93. 번호가 없으면 None."""
    m = NAMED.match(name)
    return f"{m[1].upper()}{int(m[2]):02d}" if m else None


def template():
    t = "\n".join(l for l in PROMPT_FILE.read_text(encoding="utf-8").splitlines() if not l.startswith("#")).strip()
    if not t:
        sys.exit(f"프롬프트가 비어 있습니다: {PROMPT_FILE}")
    return t


def todo():
    return [r for r in load_recipes() if not (OUT_DIR / f"{r['recipe_id']}.jpg").exists()]


def make_page():
    t, rows = template(), todo()
    cards = "\n".join(
        f'<li><div class="h"><b>{html.escape(r["recipe_id"])}</b> {html.escape(r["name"])}'
        f'<button onclick="cp(this)">복사</button></div><p>{html.escape(build_prompt(t, r))}</p></li>'
        for r in rows
    )
    PAGE.parent.mkdir(parents=True, exist_ok=True)
    PAGE.write_text(f"""<!doctype html><meta charset="utf-8"><title>Gemini 프롬프트</title>
<style>body{{font:15px system-ui;max-width:760px;margin:20px auto;padding:0 16px;background:#fff7fa}}
li{{background:#fff;border:1px solid #f1cfdc;border-radius:10px;padding:10px 12px;margin:8px 0;list-style:none}}
li.done{{opacity:.35}} .h{{display:flex;gap:8px;align-items:center}} .h button{{margin-left:auto;padding:6px 14px;font-size:15px}}
p{{margin:6px 0 0;color:#666;font-size:12px}}</style>
<h2>Gemini 프롬프트 ({len(rows)}개 남음)</h2>
<p>위에서부터 순서대로: [복사] → Gemini에 붙여넣기 → 이미지 다운로드. 순서를 건너뛰지 마세요.</p>
<ol>{cards}</ol>
<script>function cp(b){{navigator.clipboard.writeText(b.parentNode.nextSibling.textContent);b.textContent='복사됨';b.closest('li').classList.add('done')}}</script>""",
        encoding="utf-8")
    print(f"{len(rows)}개 남음 → {PAGE}")
    webbrowser.open(PAGE.as_uri())


def do_import(src, crop, yes, only_id=None, part=None):
    from PIL import Image

    seen = set(json.loads(STATE.read_text(encoding="utf-8"))) if STATE.exists() else set()
    files = sorted({f for p in PATTERNS for f in src.glob(p) if f.is_file()}, key=lambda f: f.stat().st_mtime)
    files = [f for f in files if f.name not in seen]
    rows = todo()
    if part:  # 팀원 몫: parts.json 의 그 사람 메뉴 중 아직 이미지가 없는 것만, 순서대로
        ids = json.loads(PARTS.read_text(encoding="utf-8"))[str(part)]
        rows = [r for r in rows if r["recipe_id"] in ids]
        rows.sort(key=lambda r: ids.index(r["recipe_id"]))
    if not files:
        print(f"새 Gemini 이미지가 없습니다: {src}")
        return
    if only_id:  # 자동 진행용: 가장 최근 파일 1개만, 지정한 메뉴에만 붙인다. 나머지 새 파일은 쓰지 않은 것으로 표시
        rows = [r for r in rows if r["recipe_id"] == only_id]
        if not rows:
            sys.exit(f"{only_id} 는 이미 이미지가 있거나 없는 메뉴입니다.")
        seen.update(f.name for f in files[:-1])
        files = files[-1:]
    # 이름에 번호가 있으면(R093_배추속댓국.png) 그 메뉴에 바로 붙이고, 없는 것만 내려받은 순서대로 붙인다.
    left, named = {r["recipe_id"]: r for r in rows}, []
    if not only_id:
        for f in [f for f in files if file_id(f.name)]:
            files.remove(f)
            r = left.pop(file_id(f.name), None)
            if r:
                named.append((f, r))
            else:
                print(f"{f.name}  →  건너뜀 (이미 그림이 있거나, 이 몫이 아니거나, 같은 번호가 두 번)")
        rows = list(left.values())
    if len(files) > len(rows):
        print(f"이미지 {len(files)}개가 남은 메뉴 {len(rows)}개보다 많습니다. 앞에서부터 {len(rows)}개만 씁니다.")
    pairs = named + list(zip(files, rows))
    for f, r in pairs:
        print(f"{f.name}  →  {r['recipe_id']} {r['name']}")
    if not yes:
        print(f"\n미리보기입니다. 맞으면 --yes 를 붙여 다시 실행하세요. (아래 {crop:.0%} 잘라냄)")
        return

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for f, r in pairs:
        rid = r["recipe_id"]
        img = Image.open(f).convert("RGB")
        img.save(RAW_DIR / f"{rid}.png")
        w, h = img.size
        img = img.crop((0, 0, w, round(h * (1 - crop))))  # 오른쪽 아래 별 표시 잘라냄
        img.thumbnail((APP_SIZE, APP_SIZE))
        img.save(OUT_DIR / f"{rid}.jpg", "JPEG", quality=85, optimize=True)
        manifest[rid] = {"file": f"ai/{rid}.jpg", "name": r["name"], "model": "Gemini 앱 (edu)",
                         "made": datetime.fromtimestamp(f.stat().st_mtime).strftime("%Y-%m-%d")}
        seen.add(f.name)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    STATE.write_text(json.dumps(sorted(seen), ensure_ascii=False), encoding="utf-8")
    write_app_list(manifest)
    print(f"\n{len(pairs)}개 넣음. 남은 메뉴 {len(todo())}개.")


def write_app_list(manifest=None):
    """앱이 읽는 목록(mobile/photos-ai.js)을 manifest에서 다시 만든다. 파일이 실제로 있는 것만 넣는다."""
    if manifest is None:
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    ok = {rid: m["file"] for rid, m in sorted(manifest.items()) if (OUT_DIR / f"{rid}.jpg").exists()}
    APP_LIST.write_text("// AI(Gemini)로 그린 요리 그림 목록. scripts/gemini_manual.py 가 자동으로 만든다. 손으로 고치지 않는다.\n"
                        f"window.AI_PHOTOS = {json.dumps(ok, ensure_ascii=False, indent=1)};\n", encoding="utf-8")


PAGE_HTML = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>뭐해먹장 그림 {n}번</title>
<style>body{{font:15px system-ui;max-width:780px;margin:20px auto;padding:0 16px;background:#fff7fa;color:#3d2b1f}}
.box{{background:#fff;border:2px solid #f1cfdc;border-radius:12px;padding:12px 16px;margin:12px 0}}
li{{background:#fff;border:1px solid #f1cfdc;border-radius:10px;padding:10px 12px;margin:8px 0;list-style:none}}
li.done{{opacity:.35}} .h{{display:flex;gap:8px;align-items:center}} .h button{{margin-left:auto;padding:8px 16px;font-size:15px;cursor:pointer}}
p.pr{{margin:6px 0 0;color:#777;font-size:12px}} b.id{{font-family:monospace}}</style>
<h2>뭐해먹장 요리 그림 — {n}번 몫 ({count}개: {first} ~ {last})</h2>
<div class="box"><b>매번 할 일</b><ol>
<li>gemini.google.com 에서 <b>새 채팅</b>을 연다.</li>
<li>레퍼런스 3장을 <b>ref3 → ref5 → ref1 순서로</b> 첨부한다. (깃에 없음. 팀장에게 따로 받기)</li>
<li>아래 [복사] → Gemini에 붙여넣고 보낸다.</li>
<li>이미지가 나오면 <b>다운로드</b>. 마음에 안 들면 다시 만들어도 되지만 <b>내려받는 건 메뉴당 1장만</b>.</li>
<li><b>위에서부터 순서대로</b>. 건너뛰면 그림과 메뉴 짝이 어긋난다. 못 만든 메뉴가 있으면 번호를 적어 알려 주기.</li>
</ol>내려받은 그림은 이름을 <b>R000_요리 이름.png</b> 으로 바꾼다(번호 세 자리, 예: <code>R093_배추속댓국.png</code>). 끝나면 압축해서 팀장에게 보낸다. 별 표시 자르기는 팀장 쪽 스크립트가 한다.</div>
<p>[복사]를 누른 줄은 흐려진다. 새로고침하면 다시 진해지니 어디까지 했는지 따로 적어 두면 좋다.</p>
<ol>{cards}</ol>
<script>function cp(b){{navigator.clipboard.writeText(b.parentNode.nextSibling.textContent);b.textContent='복사됨';b.closest('li').classList.add('done')}}</script>"""


def make_pack(people, done):
    t = template()
    rows = [r for r in load_recipes() if r["recipe_id"] not in done and not (OUT_DIR / f"{r['recipe_id']}.jpg").exists()]
    size = -(-len(rows) // people)
    PACK_DIR.mkdir(parents=True, exist_ok=True)
    parts = {}
    for n in range(1, people + 1):
        chunk = rows[(n - 1) * size: n * size]
        if not chunk:
            continue
        parts[str(n)] = [r["recipe_id"] for r in chunk]
        cards = "\n".join(
            f'<li><div class="h"><b class="id">{html.escape(r["recipe_id"])}</b> {html.escape(r["name"])}'
            f'<button onclick="cp(this)">복사</button></div><p class="pr">{html.escape(build_prompt(t, r))}</p></li>'
            for r in chunk)
        (PACK_DIR / f"part{n}.html").write_text(PAGE_HTML.format(n=n, count=len(chunk), first=chunk[0]["recipe_id"],
                                                                  last=chunk[-1]["recipe_id"], cards=cards), encoding="utf-8")
        print(f"{n}번: {len(chunk)}개 ({chunk[0]['recipe_id']} ~ {chunk[-1]['recipe_id']})")
    PARTS.write_text(json.dumps(parts, ensure_ascii=False, indent=1), encoding="utf-8")
    return parts


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["page", "import", "applist", "pack"])
    ap.add_argument("--from", dest="src", default=str(Path.home() / "Downloads"), help="내려받은 폴더")
    ap.add_argument("--crop", type=float, default=0.14, help="아래에서 잘라낼 비율 (기본 0.14, 별이 아래 8~13% 높이에 있음)")
    ap.add_argument("--yes", action="store_true")
    ap.add_argument("--part", type=int, help="팀원 몫 번호 (yujin/image-prompts/parts.json)")
    ap.add_argument("--people", type=int, default=3, help="pack: 나눌 인원")
    ap.add_argument("--done", default="", help="pack: 이미 만든 메뉴 ID, 쉼표로")
    ap.add_argument("--id", help="가장 최근 파일 1개를 이 메뉴 ID로만 가져온다 (자동 진행용)")
    a = ap.parse_args()
    if a.cmd == "page":
        make_page()
    elif a.cmd == "pack":
        make_pack(a.people, {x.strip() for x in a.done.split(",") if x.strip()})
    elif a.cmd == "applist":
        write_app_list()
    else:
        do_import(Path(a.src), a.crop, a.yes, a.id, a.part)


if __name__ == "__main__":
    main()
