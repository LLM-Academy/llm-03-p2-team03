// 세 함수의 처리. Supabase Edge Function(index.ts)과 내 컴퓨터 시험 서버(dev/server.mjs)가 같이 쓴다.
import { clean, DAILY_CAP } from "./rules.js";
import { kstDay, kstStart } from "./stats.js";
import { runDaily, forApp } from "./daily.js";

// 앱(다른 주소의 사이트)에서 부를 수 있게 한다. 쿠키·로그인은 쓰지 않는다.
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};
const withCors = (r) => { for (const [k, v] of Object.entries(CORS)) r.headers.set(k, v); return r; };
const empty = (status) => withCors(new Response(null, { status }));

// POST /events : 앱이 보낸 익명 기록 하나를 받는다
export async function handleEvents(request, store) {
  if (request.method === "OPTIONS") return empty(204);
  if (request.method !== "POST") return empty(405);
  if ((Number(request.headers.get("content-length")) || 0) > 4000) return empty(413);
  let body;
  try { body = await request.json(); } catch { return empty(400); }
  const e = clean(body);
  if (!e) return empty(400);
  if ((await store.countToday(e.device, kstStart(kstDay(Date.now())))) >= DAILY_CAP) return empty(429);
  await store.addEvent(e);
  return empty(204);
}

// GET /insights : 앱에 보일 문장과 합친 숫자 (이틀 넘은 것은 숨김)
export async function handleInsights(request, store) {
  if (request.method === "OPTIONS") return empty(204);
  const r = Response.json(forApp(await store.latestInsight()));
  r.headers.set("cache-control", "public, max-age=0, s-maxage=600");
  return withCors(r);
}

// POST /daily-insights : 매일 분석. 그날 결과가 이미 있으면 다시 하지 않는다.
// 그래서 누가 이 주소를 여러 번 불러도 계산·Gemini 호출은 하루 한 번뿐이고,
// 06시에 실패하면 07시 일정이 다시 시도한다.
export async function handleDaily(request, { store, catalog, env, now = Date.now() }) {
  if (request.method === "OPTIONS") return empty(204);
  const day = kstDay(now);
  if (await store.getInsight(day)) return withCors(Response.json({ day, skipped: "already" }));
  try {
    const p = await runDaily({ store, catalog, now, ai: { env } });
    return withCors(Response.json({ day: p.day, source: p.source, messages: p.messages.length, aiError: p.aiError ?? null }));
  } catch (err) {
    return withCors(Response.json({ day, error: String(err?.message || err).slice(0, 300) }, { status: 500 }));
  }
}
