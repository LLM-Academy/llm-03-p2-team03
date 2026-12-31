// 실행: node yujin/test/ai-search.test.mjs   진짜 API는 부르지 않는다. 가짜 응답으로 서버 함수를 시험한다.
import assert from "node:assert";
import { clean, handle, run } from "../mvp/api/search.mjs";
const ENV = { NAVER_CLIENT_ID: "id", NAVER_CLIENT_SECRET: "sec", GEMINI_API_KEY: "g" };
const json = (b, status = 200) => Response.json(b, { status });
const call = (...l) => json({ candidates: [{ content: { role: "model", parts: l.map(([name, query]) => ({ functionCall: { name, args: { query } }, thoughtSignature: "sig" })) } }] });
const world = (ai, naver) => { const log = { ai: [], naver: [] }; return [log, async (u, o) => { u = new URL(u); if (u.host.startsWith("generative")) { log.ai.push(JSON.parse(o.body)); return ai(log.ai.length); } log.naver.push({ u, o }); return naver(u); }]; };
const some = () => json({ items: [{ title: "<b>두부</b> &amp; 파", description: "비밀본문", link: "https://a.b/c", bloggername: "가", postdate: "20261230" }] });
let n = 0; const test = async (name, fn) => { await fn(); n++; console.log("통과", name); };

await test("태그와 문자 표시를 벗긴다", () => assert.equal(clean("<b>A</b> &#39;&lt;i&gt;&quot; &zzz;"), "A '<i>\" &zzz;"));
await test("AI가 고른 검색을 네이버에 보낸다. 다 찾으면 AI는 한 번만 부른다", async () => {
  const [log, get] = world(() => call(["search_blog", "두부 조림"], ["search_local", "부전시장 두부"]), some), r = await run("두부", ENV, get);
  assert.deepEqual(r.groups.map((g) => [g.kind, g.query, g.items.length]), [["blog", "두부 조림", 1], ["local", "부전시장 두부", 1]]);
  assert.equal(log.ai.length, 1); assert.equal(log.naver[0].u.href.split("?")[0], "https://naverapihub.apigw.ntruss.com/search/v1/blog"); assert.equal(log.naver[0].u.searchParams.get("sort"), null);
  assert.deepEqual([r.groups[0].items[0].title, r.groups[0].items[0].note], ["두부 & 파", "가 · 2026.12.30"]);
});
await test("0건이면 AI가 다시 고르고, 검색 내용은 AI에 가지 않는다", async () => {
  const [log, get] = world((i) => i === 1 ? call(["search_blog", "좁은말"], ["search_news", "두부"]) : call(["search_blog", "넓은말"]), (u) => u.searchParams.get("query") === "좁은말" ? json({ items: [] }) : some());
  const r = await run("x두부", ENV, get); assert.equal(r.groups.length, 3); assert.equal(log.ai.length, 2);
  const sent = JSON.stringify(log.ai[1]); assert(!sent.includes("비밀본문")); assert(sent.includes('"count":0')); assert(sent.includes("thoughtSignature"));
});
await test("검색은 3번을 넘지 않는다", async () => { const [log, get] = world((i) => call(...[1, 2, 3, 4].map((k) => ["search_blog", `${i}-${k}`])), () => json({ items: [] })); await run("두부", ENV, get); assert.equal(log.naver.length, 3); });
await test("AI 오류나 키 없음이면 쓴 말 그대로 찾는다", async () => {
  const [, a] = world(() => json({}, 429), some), r = await run("두부", ENV, a); assert.equal(r.ai, "failed"); assert.equal(r.groups.length, 2);
  const [log, b] = world(() => { throw 0; }, some), s = await run("두부", { ...ENV, GEMINI_API_KEY: "" }, b); assert.equal(s.ai, "off"); assert.equal(log.ai.length, 0);
});
await test("상관없는 말이면 네이버를 부르지 않는다", async () => { const [log, get] = world(() => json({ candidates: [{ content: { role: "model", parts: [{ text: "" }] } }] }), some); const r = await run("주식 추천", ENV, get); assert.deepEqual(r, { ai: "none", groups: [] }); assert.equal(log.naver.length, 0); });
await test("예전 개발자센터 키", async () => { const [log, get] = world(() => call(["search_blog", "두부"]), some); await run("두부", { ...ENV, NAVER_API: "openapi" }, get); assert.equal(log.naver[0].u.host, "openapi.naver.com"); assert.equal(log.naver[0].o.headers["X-Naver-Client-Id"], "id"); });
const req = (q, h = {}) => new Request("https://app.test/api/search/", { method: "POST", headers: { host: "app.test", origin: "https://app.test", "x-forwarded-for": Math.random() + "", ...h }, body: JSON.stringify({ q }) });
await test("입구 검사: 다른 사이트, 빈 말, 긴 말, 키 없음, 한도, 너무 잦음", async () => {
  const [, get] = world(() => call(["search_blog", "두부"]), some), [, full] = world(() => call(["search_blog", "두부"]), () => json({}, 429));
  assert.equal((await handle(req("두부", { origin: "https://evil.test" }), ENV, get)).status, 403);
  for (const q of ["", "가", "가".repeat(61), 7]) assert.equal((await handle(req(q), ENV, get)).status, 400);
  assert.equal((await (await handle(req("두부"), {}, get)).json()).error, "setup");
  assert.equal((await (await handle(req("두부"), ENV, full)).json()).error, "naver_limit");
  const s = []; for (let i = 0; i < 11; i++) s.push((await handle(req("두부", { "x-forwarded-for": "1.1.1.1" }), ENV, get)).status); assert.deepEqual([s[9], s[10]], [200, 429]);
});
console.log(`모두 통과 ${n}개`);
