// 하루 한 번 도는 분석 에이전트: 기록 읽기 → 숫자 세기 → 문장 쓰기 → 저장
import { computeStats, kstDay, kstStart } from "./stats.js";
import { writeMessages } from "./messages.js";

const DAY = 24 * 3600e3;

export async function runDaily({ store, catalog, now = Date.now(), ai = {} }) {
  await store.init();
  const today = kstDay(now);
  const events = await store.eventsSince(kstStart(today) - 31 * DAY);
  const stats = computeStats(events, catalog, today);
  const { source, model, aiError, messages } = await writeMessages(stats, ai);
  const payload = { day: today, madeAt: new Date(now).toISOString(), source, model, aiError, messages, stats };
  await store.saveInsight(today, payload);
  await store.purge(kstStart(today) - 31 * DAY);
  return payload;
}
