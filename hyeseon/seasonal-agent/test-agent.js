// 실행: node --test  (AI 응답과 검색 결과는 모두 시험용 가짜 데이터)
const test = require("node:test");
const assert = require("node:assert");
const { run, MAX_CHECKS } = require("./agent");
const { countDishes } = require("./mentions");
const { createGemini } = require("./gemini");

const post = (title, blog) => ({ title, summary: "", url: `https://blog.naver.com/${blog}/${encodeURIComponent(title)}`, date: "20261231" });
const posts = [post("굴 부추 볶음 만들기", "a"), post("굴부추볶음 비법", "b"), post("초간단 굴 부추 볶음", "c"), post("굴국밥", "d")];
const good = {
  name: "굴부추볶음", style: "볶음", taste: "짭짤", tool: "프라이팬", minutes: 15, servings: 1,
  ingredients: [{ ingredient_id: "oyster", grams: 50 }, { ingredient_id: "chives", grams: 30 }],
  seasonings: ["oil"], steps: ["굴과 부추를 식용유에 볶는다."],
};
const call = (name, args) => ({ role: "model", parts: [{ functionCall: { name, args } }] });
const fake = (replies) => ({ generate: async () => { if (!replies.length) throw new Error("Gemini 오류 429"); return replies.shift(); } });
const go = (replies) => run({ ingredient: "굴", month: 1, today: "2026-12-31", ai: fake(replies), search: async () => posts });
const pick = () => call("submitCandidates", { names: ["굴 부추 볶음", "굴국밥"] });

test("긴 이름부터 세고, 같은 블로그는 한 번, 굴전문점은 굴전이 아니다", () => {
  const got = countDishes(["굴국", "굴국밥", "굴전"], [post("굴국밥", "a"), post("또 굴국밥", "a"), post("굴전문점 후기", "b")], "굴");
  assert.deepStrictEqual(got.map((d) => [d.name, d.blogs]), [["굴국밥", 1], ["굴국", 0], ["굴전", 0]]);
});

test("통과하면 승인 대기, 출처는 센 글에서 코드가 넣고 제목은 남기지 않는다", async () => {
  const out = await go([pick(), call("checkRecipe", good)]);
  assert.strictEqual(out.status, "승인 대기");
  assert.strictEqual(out.dish, "굴부추볶음");
  assert.strictEqual(out.sources.length, 3);
  assert.ok(!JSON.stringify(out.recipe.sources).includes("title"));
});

test("고치기는 2번까지만 하고 마지막 초안을 남긴다", async () => {
  const bad = { ...good, minutes: 0 };
  const out = await go([pick(), ...Array.from({ length: 5 }, () => call("checkRecipe", bad))]);
  assert.strictEqual(out.status, "실패");
  assert.strictEqual(out.log.tools.filter((l) => l.tool === "checkRecipe").length, MAX_CHECKS);
  assert.strictEqual(out.draft.minutes, 0);
});

test("없는 도구와 도구 오류는 AI에게 돌려주고, 429는 이유를 남기고 멈춘다", async () => {
  const out = await go([pick(), call("deleteAll", {}), call("price", {})]);
  assert.ok(out.log.tools.some((l) => /없는 도구/.test(l.error)));
  assert.ok(out.log.tools.some((l) => l.tool === "price" && l.error));
  assert.match(out.log.stopReason, /429/);
  assert.strictEqual(out.status, "실패");
});

test("AI 호출은 상한을 넘지 않는다", async () => {
  const ai = createGemini({ key: "x", limit: 1, fetch: async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [] } }] }) }) });
  await ai.generate({ system: "", contents: [], declarations: [] });
  await assert.rejects(() => ai.generate({ system: "", contents: [], declarations: [] }), /상한/);
});
