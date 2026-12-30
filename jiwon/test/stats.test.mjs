import test from "node:test";
import assert from "node:assert/strict";
import { clean } from "../supabase/functions/_shared/rules.js";
import { computeStats, kstStart } from "../supabase/functions/_shared/stats.js";
import { writeMessages, sameNumbers } from "../supabase/functions/_shared/messages.js";
import { runDaily, forApp } from "../supabase/functions/_shared/daily.js";
import { sqliteStore } from "../dev/store-sqlite.mjs";
import { handleDaily } from "../supabase/functions/_shared/handlers.js";

const catalog = { recipes: new Map([["R01", "두부 양파 덮밥"], ["R02", "김치볶음밥"]]), ingredients: new Map([["egg", "달걀"], ["tofu", "두부"]]) };
const today = "2026-12-30", y = kstStart("2026-12-29");
const plan = (device, at, extra = {}) => ({ at, device, kind: "plan", age: "20대", meal_budget: 5000, recipes: ["R01"], have: ["egg"], ...extra });

test("알레르기·성별과 모르는 칸은 저장하지 않는다", () => {
  const e = clean({ device: "abcd-1234", kind: "plan", recipes: ["R01"], allergies: ["달걀"], gender: "여성", name: "홍길동", mealBudget: 5000 });
  assert.deepEqual(Object.keys(e).sort(), ["age", "device", "have", "kind", "meal_budget", "recipes"]);
});

test("이상한 값은 거른다", () => {
  assert.equal(clean({ device: "short", kind: "plan", recipes: ["R01"] }), null);
  assert.equal(clean({ device: "abcd-1234", kind: "hack", recipes: ["R01"] }), null);
  assert.deepEqual(clean({ device: "abcd-1234", kind: "plan", recipes: ["R01", "<b>"], age: "99대" }).recipes, ["R01"]);
  assert.equal(clean({ device: "abcd-1234", kind: "plan", recipes: ["R01"], age: "99대" }).age, null);
});

test("연령대 묶음은 5명 미만이면 숨긴다", () => {
  const four = [1, 2, 3, 4].map((i) => plan(`dev-000${i}`, y + 3600e3));
  assert.equal(computeStats(four, catalog, today).budgets.length, 0);
  const five = [...four, plan("dev-0005", y + 3600e3, { meal_budget: 7500 })];
  assert.deepEqual(computeStats(five, catalog, today).budgets, [{ age: "20대", n: 5, avg: 5500 }]);
});

test("같은 사람이 여러 번 짜도 한 명으로 센다, 오늘 기록은 어제에 넣지 않는다", () => {
  const s = computeStats([plan("dev-0001", y + 1), plan("dev-0001", y + 2), plan("dev-0002", y + 3), plan("dev-0003", kstStart(today) + 5)], catalog, today);
  assert.equal(s.yesterday.people, 2);
  assert.equal(s.yesterday.topMenus[0].n, 2);
});

test("즐겨찾기를 껐으면 세지 않는다", () => {
  const f = (device, kind, at) => ({ at, device, kind, recipes: ["R02"], have: [] });
  const s = computeStats([f("dev-0001", "fav", y), f("dev-0001", "unfav", y + 9), f("dev-0002", "fav", y), f("dev-0003", "fav", y)], catalog, today);
  assert.deepEqual(s.likes, [{ id: "R02", name: "김치볶음밥", n: 2 }]);
});

test("AI가 숫자를 바꾸면 버리고 정해 둔 문장을 쓴다", async () => {
  const s = computeStats([plan("dev-0001", y), plan("dev-0002", y)], catalog, today);
  const liar = async () => ({ text: JSON.stringify(["어제 300명이 식단을 짰대요!"]) });
  const r = await writeMessages(s, { model: "test/model", generate: liar });
  assert.equal(r.source, "template");
  assert.match(r.messages[0].text, /어제 하루 2명/);
  const good = async () => ({ text: JSON.stringify(["어제 2명이 식단을 짰어요~ 두부 양파 덮밥이 2명에게 인기!"]) });
  assert.equal((await writeMessages(s, { model: "test/model", generate: good })).source, "ai");
  assert.equal(sameNumbers("5,600원", "5600원이에요"), true);
});

test("AI 연결이 안 되면 그냥 정해 둔 문장 (돈 안 씀)", async () => {
  const s = computeStats([plan("dev-0001", y)], catalog, today);
  const r = await writeMessages(s, { model: "test/model", generate: async () => { throw new Error("free credits exhausted"); } });
  assert.equal(r.source, "template");
});

test("MWOHAE_AI=gemini 가 없으면 Gemini를 부르지 않는다", async () => {
  const s = computeStats([plan("dev-0001", y)], catalog, today);
  const r = await writeMessages(s, { env: { GEMINI_API_KEY: "x" } });
  assert.equal(r.source, "template");
  assert.equal(r.aiError, undefined);
});

test("장치 1: 이틀 넘은 문장은 앱에 보이지 않는다", () => {
  const p = { day: "2026-12-28", source: "ai", messages: [{ text: "어제 하루 3명이 식단을 짰어요!" }] };
  const at = (iso) => Date.parse(iso);
  assert.equal(forApp(p, at("2026-12-29T09:00:00+09:00")).messages.length, 1); // 다음 날 06시 분석 전: 보임
  assert.equal(forApp(p, at("2026-12-29T23:59:00+09:00")).messages.length, 1);
  const old = forApp(p, at("2026-12-30T09:00:00+09:00"));                       // 이틀 뒤: 숨김
  assert.equal(old.messages.length, 0);
  assert.equal(old.stale, true);
  assert.deepEqual(forApp(null).messages, []);
  const full = forApp({ ...p, stats: { yesterday: { people: 3 }, likes: [{ id: "R01", name: "두부 양파 덮밥", n: 2 }], have: [], budgets: [], windows: {}, formula: {} } }, at("2026-12-29T09:00:00+09:00"));
  assert.deepEqual(full.data.likes, [{ id: "R01", name: "두부 양파 덮밥", n: 2 }]);
  assert.equal(full.data.formula, undefined);
});

test("장치 2: 성공·실패·Gemini 실패 까닭이 실행 기록에 남는다", async () => {
  const store = sqliteStore(":memory:");
  const now = Date.parse("2026-12-30T06:05:00+09:00");
  await store.init();
  await store.addEvent({ device: "dev-0001", kind: "plan", age: null, meal_budget: 5000, recipes: ["R01"], have: [] }, now - 20 * 3600e3);
  // Gemini가 429를 내도 분석은 성공하고 까닭이 남는다
  await runDaily({ store, catalog: async () => catalog, now, ai: { model: "gemini-test", generate: async () => { throw new Error("Gemini 429 RESOURCE_EXHAUSTED"); } } });
  // 이름 사전을 못 받으면 실패로 남고, 에러가 밖으로 나간다(Vercel 실행 기록에 실패로 보임)
  await assert.rejects(runDaily({ store, catalog: async () => { throw new Error("sample.json 404"); }, now: now + 86400e3 }));
  const [fail, ok] = await store.lastRuns();
  assert.equal(ok.ok, true);
  assert.equal(ok.ai_error, "Gemini 429 RESOURCE_EXHAUSTED");
  assert.equal(ok.count, 1);
  assert.equal(fail.ok, false);
  assert.match(fail.error, /sample.json 404/);
  assert.equal((await store.latestInsight()).day, "2026-12-30"); // 실패한 날은 전날 문장이 그대로
});

test("분석은 하루 한 번만: 그날 결과가 있으면 다시 계산하지 않는다", async () => {
  const store = sqliteStore(":memory:"); await store.init();
  const now = Date.parse("2026-12-31T06:05:00+09:00"); let calls = 0;
  const catalogFn = async () => { calls++; return catalog; };
  const req = () => new Request("http://x/daily-insights", { method: "POST" });
  const a = await (await handleDaily(req(), { store, catalog: catalogFn, env: {}, now })).json();
  const b = await (await handleDaily(req(), { store, catalog: catalogFn, env: {}, now: now + 3600e3 })).json();
  assert.equal(a.day, "2026-12-31"); assert.equal(b.skipped, "already"); assert.equal(calls, 1);
});

test("앱이 다른 주소에서 불러도 되게 CORS를 준다", async () => {
  const { handleEvents } = await import("../supabase/functions/_shared/handlers.js");
  const r = await handleEvents(new Request("http://x/events", { method: "OPTIONS" }), null);
  assert.equal(r.status, 204); assert.equal(r.headers.get("access-control-allow-origin"), "*");
});
