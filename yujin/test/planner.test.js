// 실행: node yujin/test/planner.test.js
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
    assert(c.tools.includes(m.tool), `${name}: 기구`); assert(m.minutes <= c.maxMinutes, `${name}: 시간`);
    for (const s of m.seasonings) assert(c.pantry.includes(s), `${name}: 양념`);
    for (const x of m.ingredients) need[x.ingredient_id] = (need[x.ingredient_id] || 0) + x.grams * (c.people || 1);
  }
  let total = 0;
  for (const id of new Set([...Object.keys(need), ...Object.keys(c.bought || {})])) {
    const b = (c.bought || {})[id], had = b ? b.packs : 0;
    total += (b ? b.packs * b.price : 0) + Math.max(0, Math.ceil(((need[id] || 0) - had * ing[id].pack_g) / ing[id].pack_g)) * ((c.prices || {})[id] ?? ing[id].price);
  }
  assert.strictEqual(r.total, total, `${name}: 합계 ${r.total} != ${total}`);
  assert(total <= c.budget, `${name}: 예산 초과`);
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
const low = run("9 예산 3천 원", { budget: 3000 }); assert(low.short);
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

// 아낀 금액: 기획서 v3 화면 예시의 숫자가 그대로 나오는지, 더 쓴 경우를 숨기지 않는지 본다.
assert.deepStrictEqual(P.savings(15000, 5, 1, 24500), { delivery: 75000, cost: 24500, saved: 50500 });
assert.strictEqual(P.savings(15000, 3, 2, 30000).saved, 60000);
assert.strictEqual(P.savings(4000, 3, 1, 14087).saved, -2087);
const mon = P.monthly(D.delivery_base.price, D.monthly_example.people, D.monthly_example.weeks);
assert.deepStrictEqual([mon.saved, mon.meals, mon.cost, ...mon.weeks.map((w) => w.saved)], [172000, 18, 98000, 50500, 34000, 51500, 36000]);
const demoSaved = P.savings(D.delivery_base.price, demo.meals, 1, demo.total).saved; assert.strictEqual(demoSaved, 45000 - demo.total);

// 조건을 섞은 3,000가지로 안전 규칙을 다시 확인한다.
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, pick = (a, p) => a.filter(() => rnd() < p);
const keep = rows.length, t0 = Date.now();
for (let i = 0; i < 3000; i++) {
  const x = { meals: 1 + Math.floor(rnd() * 5), people: 1 + Math.floor(rnd() * 2), budget: 2000 + Math.floor(rnd() * 40) * 1000, allergies: pick(P.ALLERGENS, 0.15), tools: pick(["프라이팬", "전자레인지", "냄비"], 0.7), maxMinutes: [10, 20, 30][Math.floor(rnd() * 3)], pantry: pick(ALL, 0.9), diets: pick(Object.keys(P.DIET), 0.15), soldOut: pick(Object.keys(ing), 0.1) };
  const r = run("무작위 " + i, x); assert(!r.items.some((it) => x.soldOut.includes(it.id)));
}
// 세 끼 이하는 모든 조합을 직접 만들어, 가능한데 못 찾는 경우가 없는지 본다.
let brute = 0, tight = 0;
for (let i = 0; i < 400; i++) {
  const c = { ...base, meals: 1 + Math.floor(rnd() * 3), budget: 2000 + Math.floor(rnd() * 14) * 500, allergies: pick(P.ALLERGENS, 0.1), tools: pick(["프라이팬", "전자레인지", "냄비"], 0.7), maxMinutes: 30 };
  const pool = D.recipes.filter((r) => !P.blockReason(r, D, c)); let best = 0;
  const go = (m, s) => { if (m.length && P.basket(m, D, c).total <= c.budget) best = Math.max(best, m.length); if (m.length < c.meals) for (let k = s; k < pool.length; k++) go([...m, pool[k]], k); };
  go([], 0); assert.strictEqual(P.plan(D, c).meals, best, `전수 대조 ${JSON.stringify(c)}`); brute++; if (best < c.meals) tight++;
}
rows.length = keep;
rows.forEach((r) => console.log("| " + r.join(" | ") + " |"));
console.log(`\n아낀 금액: 시연 조건 ${demoSaved.toLocaleString()}원, 월 리포트 예시 ${mon.saved.toLocaleString()}원 (기획서 v3 예시와 일치)`);
console.log(`통과: 고정 시험 ${keep}개 + 무작위 3,000개 + 전수 대조 ${brute}개(그중 예산 부족 ${tight}개) (${Date.now() - t0}ms)`);
