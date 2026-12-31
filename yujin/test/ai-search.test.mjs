// 실행: node yujin/test/ai-search.test.mjs   진짜 API는 부르지 않는다. 가짜 응답으로 서버 함수를 시험한다.
import assert from "node:assert";
import { handle, run, RECIPES } from "../mvp/api/search.mjs";
const ENV = { GEMINI_API_KEY: "g" };
const json = (b, status = 200) => Response.json(b, { status });
const said = (text) => json({ candidates: [{ content: { role: "model", parts: [{ text }] } }] }), picks = (...l) => said(JSON.stringify({ picks: l.map(([id, why = ""]) => ({ id, why })) }));
const world = (ai) => { const log = []; return [log, async (u, o) => { log.push({ u: new URL(u), o, body: JSON.parse(o.body) }); return ai(); }]; };
let n = 0; const test = async (name, fn) => { await fn(); n++; console.log("통과", name); };

await test("끼니 메뉴만 메뉴표에 있고 번호가 겹치지 않는다", () => { const ids = RECIPES.map((r) => r.recipe_id); assert(ids.length > 200); assert.equal(new Set(ids).size, ids.length); assert(ids.includes("R01") && ids.includes("E01") && !ids.includes("S01")); });
await test("Gemini 한 곳에만, 메뉴표와 쓴 말만 보낸다", async () => {
  const [log, get] = world(() => picks(["R01", "두부가 들어가 담백해요"])), r = await run("두부 저녁", ENV, get);
  assert.deepEqual(r, { picks: [{ id: "R01", why: "두부가 들어가 담백해요" }] }); assert.equal(log.length, 1); assert.equal(log[0].u.host, "generativelanguage.googleapis.com"); assert(!log[0].u.href.includes("key=")); assert.equal(log[0].o.headers["x-goog-api-key"], "g");
  assert.equal(log[0].body.contents[0].parts[0].text, "두부 저녁"); assert(log[0].body.systemInstruction.parts[0].text.includes("R01|두부 양파 덮밥"));
});
await test("없는 번호와 겹친 번호는 버리고 12개까지만", async () => {
  const [, a] = world(() => picks(["R999"], ["R02"], ["R02"], ["S01"])); assert.deepEqual((await run("아무거나", ENV, a)).picks.map((p) => p.id), ["R02"]);
  const [, b] = world(() => picks(...RECIPES.slice(0, 30).map((r) => [r.recipe_id]))); assert.equal((await run("아무거나", ENV, b)).picks.length, 12);
});
await test("숫자나 건강 이야기가 든 까닭은 지운다", async () => { const [, get] = world(() => picks(["R01", "300원이면 돼요"], ["R02", "알레르기 걱정 없어요"], ["R03", "가".repeat(41)], ["R04", "비벼 먹기 좋아요"])); assert.deepEqual((await run("추천", ENV, get)).picks.map((p) => p.why), ["", "", "", "비벼 먹기 좋아요"]); });
await test("상관없는 말이면 빈 목록", async () => { const [, get] = world(() => picks()); assert.deepEqual(await run("주식 추천", ENV, get), { picks: [] }); });
const req = (q, h = {}) => new Request("https://app.test/api/search/", { method: "POST", headers: { host: "app.test", origin: "https://app.test", "x-forwarded-for": Math.random() + "", ...h }, body: JSON.stringify({ q }) });
const error = async (env, ai) => { const r = await handle(req("두부"), env, world(ai)[1]); return [r.status, (await r.json()).error]; };
await test("AI 오류를 알맞게 알린다", async () => {
  assert.deepEqual(await error({}, () => picks()), [503, "setup"]); assert.deepEqual(await error(ENV, () => json({}, 429)), [429, "ai_limit"]); assert.deepEqual(await error(ENV, () => json({}, 403)), [503, "ai_key"]);
  assert.deepEqual(await error(ENV, () => said("미안해요")), [502, "ai_down"]); assert.deepEqual(await error(ENV, () => { throw new Error("끊김"); }), [502, "ai_down"]);
});
await test("입구 검사: 다른 사이트, 빈 말, 긴 말, 너무 잦음", async () => {
  const [, get] = world(() => picks(["R01"]));
  assert.equal((await handle(req("두부", { origin: "https://evil.test" }), ENV, get)).status, 403);
  for (const q of ["", "가", "가".repeat(61), 7]) assert.equal((await handle(req(q), ENV, get)).status, 400);
  const s = []; for (let i = 0; i < 11; i++) s.push((await handle(req("두부", { "x-forwarded-for": "1.1.1.1" }), ENV, get)).status); assert.deepEqual([s[9], s[10]], [200, 429]);
});
console.log(`모두 통과 ${n}개`);
