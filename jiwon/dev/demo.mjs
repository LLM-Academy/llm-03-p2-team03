// 내 컴퓨터 시험: 예시 기록(가짜)을 만들어 넣고, 분석 에이전트를 한 번 돌려 결과를 보여 준다.
// 실행: node dev/demo.mjs [SQLite 파일 경로]   (인터넷·돈 쓰지 않음)
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { rmSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || join(tmpdir(), "mwohae-demo.sqlite");
rmSync(file, { force: true });
process.env.MWOHAE_SQLITE = file;
process.env.MWOHAE_APP_DIR = resolve(here, "../../yujin/mvp");

const { makeStore } = await import("../lib/store.js");
const { loadCatalog } = await import("../lib/catalog.js");
const { runDaily } = await import("../lib/daily.js");
const { clean, AGES, GENDERS } = await import("../lib/rules.js");
const events = await import("../api/events.js");
const insights = await import("../api/insights.js");

// 매번 같은 결과가 나오게 하는 난수
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const store = await makeStore(); await store.init();
const catalog = await loadCatalog();
const recipeIds = [...catalog.recipes.keys()], fridge = ["egg", "kimchi", "tofu", "onion", "leek", "potato", "ramen", "spam", "tuna", "mandu"];
const now = Date.parse("2026-12-30T07:00:00+09:00"), H = 3600e3;

// 예시 사용자 60명: 지난 20일 동안 식단을 짜고 즐겨찾기를 누른다
let n = 0;
for (let u = 0; u < 60; u++) {
  const device = `demo-${String(u).padStart(4, "0")}`;
  const age = rnd() < 0.85 ? pick(AGES.slice(0, 3)) : null, gender = rnd() < 0.85 ? pick(GENDERS) : null;
  const pref = recipeIds.slice(u % 7 * 3, u % 7 * 3 + 12); // 비슷한 사람끼리 비슷한 메뉴
  for (let k = 0, times = 1 + Math.floor(rnd() * 3); k < times; k++) {
    const at = now - Math.floor(rnd() * 20 * 24) * H - (k === 0 && u < 14 ? -0 : 0);
    const e = clean({ device, kind: "plan", age, gender, mealBudget: 3000 + Math.round(rnd() * 8) * 500 + (gender === "남성" ? 500 : 0),
      recipes: Array.from({ length: 3 + Math.floor(rnd() * 5) }, () => pick(pref)), have: fridge.filter(() => rnd() < 0.35) });
    await store.addEvent(e, at); n++;
  }
  // 어제(12/29) 식단 짠 사람 14명
  if (u < 14) { await store.addEvent(clean({ device, kind: "plan", age, gender, mealBudget: 5000, recipes: [pick(pref), pick(pref), recipeIds[0]], have: ["egg", "kimchi"] }), now - (10 + u % 10) * H); n++; }
  if (rnd() < 0.6) { const r = pick(pref.slice(0, 4)); await store.addEvent(clean({ device, kind: "fav", recipes: [r] }), now - Math.floor(rnd() * 6 * 24) * H); n++; }
}

// 앱이 보내는 길을 그대로 시험: 정상 1건, 알레르기를 끼워 보낸 것, 이상한 값
const post = (b) => events.POST(new Request("http://x/api/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }));
const ok = await post({ device: "demo-api-1", kind: "plan", age: "20대", gender: "여성", mealBudget: 4500, recipes: ["R01"], have: ["egg"], allergies: ["달걀"] });
const bad = await post({ device: "x", kind: "plan", recipes: ["<script>"] });
console.log(`예시 기록 ${n}건 넣음 · API 정상 요청 ${ok.status} · 이상한 요청 ${bad.status}`);
const saved = (await store.eventsSince(0)).find((e) => e.device === "demo-api-1");
console.log("API로 저장된 칸:", Object.keys(saved).join(", "), "(알레르기 칸 없음)");

const p = await runDaily({ store, catalog: () => catalog, now });
console.log(`\n=== ${p.day} 분석 결과 (문장: ${p.source}) — 예시 데이터 ===`);
for (const m of p.messages) console.log(`• ${m.text}\n    └ ${m.basis}`);
console.log(`\n숨긴 연령·성별 묶음(5명 미만): ${p.stats.hidden.budgetGroups}개`);
console.log("\n앱이 받는 응답(/api/insights):", JSON.stringify(await (await insights.GET()).json()).slice(0, 300), "…");
