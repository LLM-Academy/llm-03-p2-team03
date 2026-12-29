// 실행: node yujin/test/planner.test.js
// 나눠서 동시에 실행: 뒤에 0/4, 1/4, 2/4, 3/4를 붙인다. 넷을 합치면 전수 대조 400개를 모두 본다.
const fs = require("fs"), path = require("path"), assert = require("assert");
const P = require("../mvp/planner.js");
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "../mvp/assets/sample.json"), "utf8"));
const ALL = D.seasonings.map((s) => s.seasoning_id);
const base = { meals: 3, people: 1, budget: 20000, allergies: ["달걀"], tools: ["프라이팬", "전자레인지"], maxMinutes: 20, pantry: ALL };
const ing = Object.fromEntries(D.ingredients.map((i) => [i.ingredient_id, i]));
const sea = Object.fromEntries(D.seasonings.map((i) => [i.seasoning_id, i]));
const rows = [];
// 엔진 함수를 다시 쓰지 않고, 결과를 처음부터 따로 계산해 맞춰 본다.
function check(name, c, r) {
  const need = {};
  for (const m of r.menu) {
    const parts = [...m.ingredients.map((x) => ing[x.ingredient_id]), ...m.seasonings.map((s) => sea[s])];
    for (const p of parts) for (const a of c.allergies || []) assert(!p.allergens.includes(a), `${name}: ${m.name}에 ${a}`);
    assert(m.tool.split(", ").every((t) => c.tools.includes(t)), `${name}: 기구`); assert(m.minutes <= c.maxMinutes, `${name}: 시간`);
    for (const s of m.seasonings) assert(c.pantry.includes(s), `${name}: 양념`);
    for (const x of m.ingredients) if (!(c.have || []).includes(x.ingredient_id)) need[x.ingredient_id] = (need[x.ingredient_id] || 0) + x.grams * (c.people || 1);
  }
  let total = 0;
  for (const id of new Set([...Object.keys(need), ...Object.keys(c.bought || {})])) {
    const b = (c.bought || {})[id], had = b ? b.packs : 0;
    total += (b ? b.packs * b.price : 0) + Math.max(0, Math.ceil(((need[id] || 0) - had * ing[id].pack_g) / ing[id].pack_g)) * ((c.prices || {})[id] ?? ing[id].price);
  }
  assert.strictEqual(r.total, total, `${name}: 합계 ${r.total} != ${total}`);
  assert(total <= c.budget, `${name}: 예산 초과`);
  assert(!r.items.some((i) => (c.have || []).includes(i.id)), `${name}: 집에 있는 재료를 또 삼`);
  const mc = P.mealCosts(r.menu, r.items, c.people); assert.strictEqual(mc.costs.reduce((s, v) => s + v, 0) + Math.round(mc.other), Math.round(total), `${name}: 끼니 금액 합`);
  rows.push([name, `${r.meals}/${c.meals}끼`, `${total.toLocaleString()}원`, r.menu.map((m) => m.name).join(", ") || "추천 없음"]);
  return r;
}
const run = (name, x) => { const c = { ...base, ...x }; return check(name, c, P.plan(D, c)); };

const demo = run("1 대표 시연 조건", {}); assert.strictEqual(demo.meals, 3); assert.strictEqual(new Set(demo.menu.map((m) => m.recipe_id)).size, 3, "메뉴가 겹침");
run("2 예산 1만 원", { budget: 10000 });
const mw = run("3 전자레인지만", { tools: ["전자레인지"] }); assert(mw.menu.every((m) => m.tool === "전자레인지"));
run("4 달걀 알레르기 없음", { allergies: [] });
run("5 주말 세 끼(6끼)", { meals: 6, budget: 40000 });
const soy = run("6 대두·밀 알레르기", { allergies: ["대두", "밀"] }); assert(soy.menu.every((m) => !m.seasonings.includes("soy")));
const veg = run("7 채식", { diets: ["채식"] }); assert(veg.menu.every((m) => !m.ingredients.some((x) => ing[x.ingredient_id].kind)));
run("8 10분 안에", { maxMinutes: 10 });
const low = run("9 예산 2천 원", { budget: 2000 }); assert(low.short);
run("10 2인 저녁 세 끼", { people: 2, budget: 40000 });
const txt = run("11 '계란, 키위' 직접 입력", { allergies: [], allergyText: "계란, 키위" });
assert(!txt.menu.some((m) => m.ingredients.some((x) => x.ingredient_id === "egg"))); assert.deepStrictEqual(txt.unknown, ["키위"]);
const none = run("12 기구 없음", { tools: [] }); assert.strictEqual(none.meals, 0);
run("13 스물한 끼", { meals: 21, budget: 100000, allergies: [] });

const id0 = demo.items[0].id;
const so = run("14 품절 뒤 재구성", { soldOut: [id0] }); assert(!so.items.some((i) => i.id === id0));
const first = demo.items[0], up = { [first.id]: first.price * 3 };
run("15 현장 가격 3배", { prices: up });
const bought = { [first.id]: { packs: first.packs, price: first.price } };
const second = demo.items[1];
const bo = run("16 하나 산 뒤 다른 품목 품절", { bought, soldOut: [second.id] }); assert.strictEqual(bo.spent, first.packs * first.price);
const sw = P.swap(D, base, demo.menu.map((m) => m.recipe_id), 1);
check("17 한 끼만 교체", base, sw); assert.strictEqual(sw.menu[0].recipe_id, demo.menu[0].recipe_id); assert.strictEqual(sw.menu[2].recipe_id, demo.menu[2].recipe_id); assert.notStrictEqual(sw.menu[1].recipe_id, demo.menu[1].recipe_id);
assert.deepStrictEqual(P.plan(D, base).menu, demo.menu);
const hv = run("18 양파·양배추가 집에 있음", { have: ["onion", "cabbage"] }); assert(hv.total <= demo.total);
run("19 매일 저녁 7끼", { meals: 7, budget: 40000 });
// 끼니 금액, 마트 비교, 지난주 비교를 손으로 센 값과 맞춘다.
const two = [{ ingredients: [{ ingredient_id: "onion", grams: 100 }] }, { ingredients: [{ ingredient_id: "onion", grams: 200 }] }];
const tb = P.basket(two, D, { people: 1 }); assert.deepStrictEqual(P.mealCosts(two, tb.items, 1), { costs: [720, 1440], other: 0 });
assert.deepStrictEqual(P.compareMart(P.basket([{ ingredients: [{ ingredient_id: "onion", grams: 1500 }, { ingredient_id: "tofu", grams: 100 }] }], D, {}).items, D), { market: 4320, mart: 6220, names: ["양파"], missing: ["두부"] });
assert.deepStrictEqual(["onion", "zucchini", "tofu"].map((x) => P.drop(D, x)), [840, 0, 0]);
// 출처: 곳과 날짜가 같은 재료끼리만 묶고, 직접 입력한 값과 쓰지 않는 재료는 뺀다.
assert.deepStrictEqual(P.origins([{ id: "onion" }, { id: "tofu" }, { id: "leek" }, { id: "mackerel" }, { id: "egg", changed: true }, { id: "pork", unused: true }], D), [
  { origin: "부전시장", date: "2026-12-24", names: ["양파", "대파"] }, { origin: "전국 상표 제품", date: "2026-12-23", names: ["두부"] }, { origin: "부전시장", date: "2026-12-23", names: ["고등어"] }]);
for (const i of D.ingredients) assert(i.origin && i.price_date && (i.origin === "부전시장") === i.source.includes("부전시장"), `${i.name}: 출처`);
assert.deepStrictEqual([demo.total, 45000 - demo.total], [14077, 30923], "시연 숫자가 바뀜: 발표 자료도 함께 고칠 것");

// 아낀 금액: 기획서 v3 화면 예시의 숫자가 그대로 나오는지, 더 쓴 경우를 숨기지 않는지 본다.
assert.deepStrictEqual(P.savings(15000, 5, 1, 24500), { delivery: 75000, cost: 24500, saved: 50500 });
assert.strictEqual(P.savings(15000, 3, 2, 30000).saved, 60000);
assert.strictEqual(P.savings(4000, 3, 1, 14087).saved, -2087);
const mon = P.monthly(D.delivery_base.price, D.monthly_example.people, D.monthly_example.weeks);
assert.deepStrictEqual([mon.saved, mon.meals, mon.cost, ...mon.weeks.map((w) => w.saved)], [172000, 18, 98000, 50500, 34000, 51500, 36000]);
const demoSaved = P.savings(D.delivery_base.price, demo.meals, 1, demo.total).saved; assert.strictEqual(demoSaved, 45000 - demo.total);

// 새로 넣은 알레르기 8가지: 고기는 종류와 알레르기 표시가 늘 함께 있고, 고르면 그 메뉴가 빠진다.
for (const i of D.ingredients) if (["소고기", "돼지고기", "닭고기"].includes(i.kind)) assert(i.allergens.includes(i.kind), `${i.name}: 알레르기 표시 빠짐`);
for (const a of ["소고기", "돼지고기", "닭고기", "오징어", "토마토", "메밀", "복숭아", "아황산류"]) assert(P.ALLERGENS.includes(a), a);
const wide = { ...base, allergies: [], tools: ["프라이팬", "냄비", "전자레인지", "찜기", "믹서"], maxMinutes: 999 }, has = (r, id) => r.ingredients.some((x) => x.ingredient_id === id);
for (const [a, id] of [["돼지고기", "pork"], ["닭고기", "chicken"]]) { const hit = D.recipes.filter((r) => has(r, id)); assert(hit.length > 0); for (const r of hit) { assert.strictEqual(P.blockReason(r, D, wide), null); assert(P.blockReason(r, D, { ...wide, allergies: [a] }).startsWith(`${a} 알레르기`), r.name); } }
assert.deepStrictEqual(P.unknownWords(D, "쇠고기, 복숭아, 아황산, 키위"), ["키위"]);
run("20 돼지고기·닭고기 알레르기", { allergies: ["돼지고기", "닭고기"] });

// 공공데이터 레시피: 가리키는 재료·양념이 모두 있고, 도구는 화면에서 고를 수 있는 것뿐이며, 도구가 둘이면 둘 다 있어야 한다.
const TOOLS = ["프라이팬", "냄비", "전자레인지", "찜기", "믹서"], N = JSON.parse(fs.readFileSync(path.join(__dirname, "../mvp/mobile/nutrition.json"), "utf8"));
assert.strictEqual(new Set(D.recipes.map((r) => r.recipe_id)).size, D.recipes.length); assert.strictEqual(new Set(D.recipes.map((r) => r.name)).size, D.recipes.length);
for (const r of D.recipes) { assert(r.ingredients.every((x) => ing[x.ingredient_id] && x.grams > 0 && N.foods[x.ingredient_id]), `${r.name}: 재료`); assert(r.seasonings.every((s) => sea[s]), `${r.name}: 양념`); assert(r.tool.split(", ").every((t) => TOOLS.includes(t)), `${r.name}: 도구`); if (r.source) assert(r.review.includes("만들어 보기 전"), r.name); }
const steam = D.recipes.find((r) => r.name === "새우완자찜"), any = { ...wide, tools: TOOLS, maxMinutes: 999 };
assert.strictEqual(P.blockReason(steam, D, any), null); assert.strictEqual(P.blockReason(steam, D, { ...any, tools: ["냄비"] }), "찜기 없음");
for (const r of D.recipes) assert.strictEqual(P.blockReason(r, D, any), null, r.name);
for (const r of D.recipes.filter((r) => has(r, "beef"))) for (const x of [{ diets: ["채식"] }, { diets: ["소고기 제외"] }, { allergies: ["소고기"] }]) assert(P.blockReason(r, D, { ...any, ...x }), r.name);
run("21 찜기와 믹서까지", { tools: TOOLS, maxMinutes: 999, allergies: [] });

// "없어요": 그 재료를 쓴 끼니만 바꾸고, 장보기 목록이 가장 덜 바뀌는지 모든 메뉴를 넣어 보며 따로 센다.
{
  const buys = (menu, c, out) => new Set(menu.flatMap((r) => r.ingredients.map((x) => x.ingredient_id)).filter((id) => id !== out && !(c.have || []).includes(id)));
  const moved = (a, b) => [...b].filter((id) => !a.has(id)).length + [...a].filter((id) => !b.has(id)).length;
  const lines = rows.length; let one = 0, two = 0, less = 0;
  for (const c of [base, { ...base, allergies: [] }, { ...base, have: ["onion", "cabbage"] }, { ...base, meals: 5, budget: 35000 }, { ...base, meals: 4, budget: 30000, allergies: [], tools: TOOLS, maxMinutes: 30, have: ["egg", "leek"] }]) {
    const p = P.plan(D, c), ids = p.menu.map((m) => m.recipe_id);
    for (const it of p.items) {
      const r = P.replace(D, c, ids, it.id), at = p.menu.map((m, i) => has(m, it.id) ? i : -1).filter((i) => i >= 0), after = { ...c, soldOut: [it.id] }, a = buys(p.menu, c, it.id);
      const pool = D.recipes.filter((x) => !P.blockReason(x, D, after)); let best = Infinity;
      const go = (menu, k) => { if (k === at.length) { if (new Set(menu).size === menu.length && P.basket(menu, D, after).total <= c.budget) best = Math.min(best, moved(a, buys(menu, c, it.id))); return; } for (const x of pool) { const m = menu.slice(); m[at[k]] = x; go(m, k + 1); } };
      if (at.length > 2) continue; go(p.menu, 0); if (best === Infinity) continue;
      check(`없어요 ${it.name}`, after, r); p.menu.forEach((m, i) => { if (!at.includes(i)) assert.strictEqual(r.menu[i], m, "다른 끼니가 바뀜"); });
      assert(!r.menu.some((m) => has(m, it.id))); assert.strictEqual(moved(a, buys(r.menu, c, it.id)), best, `${it.name}: 목록이 더 바뀜`);
      const was = P.plan(D, after, ids.filter((_, i) => !at.includes(i))); if (moved(a, buys(was.menu, c, it.id)) > best) less++; at.length > 1 ? two++ : one++;
    }
  }
  assert(one > 5 && two > 0 && less > 0, `없어요 시험 수 ${one}, ${two}, ${less}`); rows.length = lines; rows.push(["22 없어요: 장보기 목록이 가장 덜 바뀜", `한 끼 ${one}번, 두 끼 ${two}번`, `전보다 덜 바뀐 경우 ${less}번`, "모든 메뉴와 대조"]);
}

// 조건을 섞은 3,000가지로 안전 규칙을 다시 확인한다.
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, pick = (a, p) => a.filter(() => rnd() < p);
const keep = rows.length, t0 = Date.now();
for (let i = 0; i < 3000; i++) {
  const x = { meals: 1 + Math.floor(rnd() * 5), people: 1 + Math.floor(rnd() * 2), budget: 2000 + Math.floor(rnd() * 40) * 1000, allergies: pick(P.ALLERGENS, 0.15), tools: pick(TOOLS, 0.7), maxMinutes: [10, 20, 30, 999][Math.floor(rnd() * 4)], pantry: pick(ALL, 0.9), diets: pick(Object.keys(P.DIET), 0.15), soldOut: pick(Object.keys(ing), 0.1), have: pick(Object.keys(ing), 0.1) };
  const r = run("무작위 " + i, x); assert(!r.items.some((it) => x.soldOut.includes(it.id)));
}
// 세 끼 이하는 모든 조합을 직접 만들어, 가능한데 못 찾는 경우가 없는지 본다.
let brute = 0, tight = 0; const [part, parts] = (process.argv[2] || "0/1").split("/").map(Number); assert(parts >= 1 && part >= 0 && part < parts, "나누기 값");
for (let i = 0; i < 400; i++) {
  const c = { ...base, meals: 1 + Math.floor(rnd() * 3), budget: 2000 + Math.floor(rnd() * 14) * 500, allergies: pick(P.ALLERGENS, 0.1), tools: pick(TOOLS, 0.7), maxMinutes: 30 };
  if (i % parts !== part) continue;
  const pool = D.recipes.filter((r) => !P.blockReason(r, D, c)); let best = 0;
  const go = (m, s) => { if (best === c.meals) return; if (m.length && P.basket(m, D, c).total <= c.budget) best = Math.max(best, m.length); if (m.length < c.meals) for (let k = s; k < pool.length; k++) go([...m, pool[k]], k); };
  go([], 0); assert.strictEqual(P.plan(D, c).meals, best, `전수 대조 ${JSON.stringify(c)}`); brute++; if (best < c.meals) tight++;
}
rows.length = keep;
rows.forEach((r) => console.log("| " + r.join(" | ") + " |"));
console.log(`\n아낀 금액: 시연 조건 ${demoSaved.toLocaleString()}원, 월 리포트 예시 ${mon.saved.toLocaleString()}원 (기획서 v3 예시와 일치)`);
console.log(`통과: 고정 시험 ${keep}개 + 무작위 3,000개 + 전수 대조 ${brute}개(그중 예산 부족 ${tight}개) (${Date.now() - t0}ms)`);
