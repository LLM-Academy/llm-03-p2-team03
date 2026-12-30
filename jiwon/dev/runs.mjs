// 최근 분석 실행 기록 보기: 성공했는지, 실패 까닭, Gemini가 안 된 까닭
// 시험 DB: node dev/runs.mjs [SQLite 파일, 기본 .local/test.sqlite]
// 진짜 서버의 기록은 Supabase 대시보드 → Table Editor → runs 에서 본다.
import { fileURLToPath } from "node:url";
import { sqliteStore } from "./store-sqlite.mjs";
const store = sqliteStore(process.argv[2] || fileURLToPath(new URL("../.local/test.sqlite", import.meta.url)));
await store.init();
for (const r of await store.lastRuns(14)) {
  const when = new Date(r.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
  console.log(`${r.ok ? "성공" : "실패"}  ${when}  ${r.ok ? `문장 ${r.count}개 (${r.source})${r.ai_error ? `  Gemini 안 됨: ${r.ai_error}` : ""}` : r.error.split("\n")[0]}`);
}
