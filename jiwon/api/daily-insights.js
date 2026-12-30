// 매일 아침 6시(한국 시간) Vercel Schedules가 부르는 비공개 함수. 인터넷 주소가 없다.
import { handleSchedule } from "@vercel/schedules";
import { makeStore } from "../lib/store.js";
import { loadCatalog } from "../lib/catalog.js";
import { runDaily } from "../lib/daily.js";

export const POST = handleSchedule(async (meta) => {
  const p = await runDaily({ store: await makeStore(), catalog: await loadCatalog() });
  console.log(`daily-insights ${meta.executionId} ${p.day} 문장 ${p.messages.length}개 (${p.source})`);
});
