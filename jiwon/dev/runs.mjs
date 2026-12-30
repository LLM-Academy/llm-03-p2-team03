// 최근 분석 실행 기록 보기: 성공했는지, 실패 까닭, Gemini가 안 된 까닭
// 배포 DB: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY를 넣고 실행 / 시험 DB: node dev/runs.mjs <SQLite 파일>
import { makeStore } from "../lib/store.js";
if (process.argv[2]) process.env.MWOHAE_SQLITE = process.argv[2];
const store = await makeStore();
await store.init();
for (const r of await store.lastRuns(14)) {
  const when = new Date(r.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
  console.log(`${r.ok ? "성공" : "실패"}  ${when}  ${r.ok ? `문장 ${r.count}개 (${r.source})${r.ai_error ? `  Gemini 안 됨: ${r.ai_error}` : ""}` : r.error.split("\n")[0]}`);
}
