// 실행: node --test test.js test-tools.js  (검색 결과와 레시피 초안은 시험용 가짜 데이터)
const test = require("node:test");
const assert = require("node:assert");
const { createTools } = require("./tools");

const post = (title, url = title) => ({ title, summary: "", url, date: "20261231" });
const make = (posts = [post("굴 요리", "u1")]) => createTools({ search: async () => posts, today: "2026-12-31" });
const draft = (over = {}) => ({
  name: "굴 부추 볶음", style: "볶음", taste: "짭짤", tool: "프라이팬", minutes: 15, servings: 1,
  ingredients: [{ ingredient_id: "oyster", grams: 50 }, { ingredient_id: "chives", grams: 30 }],
  seasonings: ["oyster_sauce", "oil"], steps: ["굴을 씻고 부추를 썬다.", "기름에 볶다가 굴소스를 넣는다."], sources: ["u1"], ...over,
});
async function checked(over) {
  const t = make();
  await t.searchBlog({ query: "굴 레시피", ingredient: "굴" });
  return t.checkRecipe(draft(over));
}

test("굴소스, 굴비, 얼굴 글은 굴 글로 세지 않는다", async () => {
  const t = make([post("굴소스 볶음밥"), post("굴비 굽기"), post("얼굴이 환해지는 차"), post("통영 굴 무침"), post("굴전과 굴소스")]);
  const got = await t.searchBlog({ query: "굴", ingredient: "굴" });
  assert.deepStrictEqual(got.map((p) => p.title), ["통영 굴 무침", "굴전과 굴소스"]);
});

test("정상 초안은 통과하고 알레르기·금액·표시는 코드가 넣는다", async () => {
  const r = await checked();
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(r.status, "통과");
  assert.ok(r.allergens.includes("조개류") && r.allergens.includes("대두"));
  assert.ok(r.price.total > 0 && r.price.label === "추정");
  assert.match(r.recipe.review, /AI 생성/);
});

test("재료표에 없는 재료는 보류하고 금액과 알레르기를 비운다", async () => {
  const r = await checked({ ingredients: [...draft().ingredients, { ingredient_id: "", name: "매생이", grams: 30 }] });
  assert.strictEqual(r.status, "보류");
  assert.strictEqual(r.price, null);
  assert.strictEqual(r.allergens, null);
});

test("조리 순서에만 있는 재료는 고치게 한다", async () => {
  const r = await checked({ steps: ["굴과 부추를 볶고 계란을 푼 뒤 참기름을 두른다."] });
  assert.strictEqual(r.status, "고치기");
  assert.ok(r.errors.some((e) => e.includes("egg")) && r.errors.some((e) => e.includes("sesame")));
});

test("김이 오른 찜기, 무침은 김·무로 세지 않는다", () => {
  const found = make().mentioned(["김이 오른 찜기에 찐다.", "무침 양념에 버무린다."]);
  assert.ok(!found.has("laver") && !found.has("radish"));
});

test("검색에 없던 URL과 같은 이름의 메뉴는 걸린다", async () => {
  const r = await checked({ name: "굴 파전", sources: ["https://example.com/made-up"] });
  assert.ok(r.errors.some((e) => e.includes("URL")));
  assert.ok(r.errors.some((e) => e.includes("같은 이름")));
});

test("비었거나 모양이 틀린 초안에도 멈추지 않는다", () => {
  assert.strictEqual(make().checkRecipe({}).status, "고치기");
  assert.strictEqual(make().checkRecipe(null).status, "고치기");
});

test("간이 배도록, 다이아몬드, 토마토케첩은 다른 재료로 세지 않는다", () => {
  const found = make().mentioned(["간이 배도록 무친다. 다이아몬드 모양 칼집을 낸다. 토마토케첩을 넣는다."]);
  assert.deepStrictEqual([...found.keys()], ["ketchup"]);
});

test("다르게 부른 재료도 잡고, 배를 갈아 넣는 배는 남긴다", () => {
  const t = make();
  const ids = [...t.mentioned(["쇠고기를 정종에 재우고 맛살과 치즈를 올린다. 기름을 두른다."]).keys()].sort();
  assert.deepStrictEqual(ids, ["beef", "cheese", "crabstick", "oil", "rice_wine"]);
  assert.ok(t.mentioned(["배를 갈아 넣는다."]).has("pear"));
  assert.ok(!t.mentioned(["오징어 배를 갈라 손질한다."]).has("pear"));
});

test("틀린 id는 고치게 하고, 부침가루는 보류한다", async () => {
  const wrong = await checked({ ingredients: [...draft().ingredients, { ingredient_id: "green_onion", grams: 10 }] });
  assert.strictEqual(wrong.status, "고치기");
  const flour = await checked({ steps: ["굴과 부추에 부침가루를 묻혀 굽는다."] });
  assert.strictEqual(flour.status, "보류");
});
