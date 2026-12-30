// GET /api/insights : 앱 첫 화면 카드에 띄울 오늘의 문장 (숫자 원본 stats는 보내지 않는다, 이틀 넘은 문장은 숨김)
import { makeStore } from "../lib/store.js";
import { forApp } from "../lib/daily.js";

export async function GET() {
  const store = await makeStore();
  await store.init();
  return Response.json(forApp(await store.latestInsight()), { headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
}
