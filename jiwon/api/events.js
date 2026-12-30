// POST /api/events : 앱이 익명 이용 기록을 보낸다
import { clean, DAILY_CAP } from "../lib/rules.js";
import { makeStore } from "../lib/store.js";
import { kstDay, kstStart } from "../lib/stats.js";

let ready = null;

export async function POST(request) {
  if ((request.headers.get("content-length") | 0) > 4000) return new Response(null, { status: 413 });
  let body;
  try { body = await request.json(); } catch { return new Response(null, { status: 400 }); }
  const e = clean(body);
  if (!e) return new Response(null, { status: 400 });
  const store = await makeStore();
  ready ??= store.init();
  await ready;
  if ((await store.countToday(e.device, kstStart(kstDay(Date.now())))) >= DAILY_CAP) return new Response(null, { status: 429 });
  await store.addEvent(e);
  return new Response(null, { status: 204 });
}
