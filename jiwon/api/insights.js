// GET /api/insights : 앱 첫 화면 카드에 띄울 오늘의 문장 (숫자 원본 stats는 보내지 않는다)
import { makeStore } from "../lib/store.js";

export async function GET() {
  const store = await makeStore();
  await store.init();
  const p = await store.latestInsight();
  const body = p ? { day: p.day, source: p.source, messages: p.messages } : { day: null, messages: [] };
  return Response.json(body, { headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
}
