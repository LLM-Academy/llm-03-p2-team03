// 하루 한 번 도는 분석 에이전트: 기록 읽기 → 숫자 세기 → 문장 쓰기 → 저장
import { computeStats, kstDay, kstStart } from "./stats.js";
import { writeMessages } from "./messages.js";

const DAY = 24 * 3600e3;
export const MAX_AGE_DAYS = 1; // 어제 만든 문장까지만 앱에 보인다 (오늘 06시 분석 전에도 보이게)

// catalog은 이름 사전을 주는 함수. 사전 받기가 실패해도 실패 기록이 남게 안에서 부른다
export async function runDaily({ store, catalog, now = Date.now(), ai = {} }) {
  const today = kstDay(now);
  try {
    await store.init();
    const events = await store.eventsSince(kstStart(today) - 31 * DAY);
    const stats = computeStats(events, await catalog(), today);
    const { source, model, aiError, messages } = await writeMessages(stats, ai);
    const payload = { day: today, madeAt: new Date(now).toISOString(), source, model, aiError, messages, stats };
    await store.saveInsight(today, payload);
    await store.purge(kstStart(today) - 31 * DAY);
    // 장치 2: 성공해도 기록한다. Gemini가 안 됐으면 그 까닭(aiError)도 남는다
    await store.logRun({ at: now, day: today, ok: true, source, aiError: aiError ?? null, count: messages.length });
    return payload;
  } catch (err) {
    // 장치 2: 실패하면 까닭을 남기고, Vercel 실행 기록에도 실패로 보이게 다시 던진다
    const error = String(err?.stack || err).slice(0, 1000);
    try { await store.logRun({ at: now, day: today, ok: false, error }); } catch (e2) { console.error("실패 기록도 못 남김", e2); }
    throw err;
  }
}

// 장치 1: 앱에 줄 문장과 숫자. 만든 지 이틀이 넘었으면(분석이 계속 실패) 숨긴다.
export function forApp(payload, now = Date.now()) {
  if (!payload) return { day: null, messages: [] };
  const age = Math.round((kstStart(kstDay(now)) - kstStart(payload.day)) / DAY);
  if (age > MAX_AGE_DAYS) return { day: payload.day, stale: true, messages: [] };
  // 탭 화면에 그릴 숫자: 이미 합친 값만 (5명 미만 나이대, 1명만 고른 메뉴는 stats에서 이미 빠짐)
  const s = payload.stats || {};
  const data = s.yesterday && { yesterday: s.yesterday, likes: s.likes, have: s.have, budgets: s.budgets, windows: s.windows };
  return { day: payload.day, madeAt: payload.madeAt, source: payload.source, messages: payload.messages, data };
}
