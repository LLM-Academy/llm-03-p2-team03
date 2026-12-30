// 내 컴퓨터 시험: 예시 기록(가짜)을 만들어 넣고, 분석 에이전트를 한 번 돌려 결과를 보여 준다.
// 실행: node dev/demo.mjs [SQLite 파일 경로]   (인터넷·돈 쓰지 않음)
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { rmSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || join(tmpdir(), "mwohae-demo.sqlite");
rmSync(file, { force: true });
process.env.MWOHAE_SQLITE = file;
process.env.MWOHAE_APP_DIR = resolve(here, "../../yujin/mvp");

const { makeStore } = await import("../lib/store.js");
const { loadCatalog } = await import("../lib/catalog.js");
const { runDaily } = await import("../lib/daily.js");
const events = await import("../api/events.js");
const insights = await import("../api/insights.js");

const { seedSample } = await import("./seed.mjs");
const store = await makeStore(); await store.init();
const catalog = await loadCatalog();
const now = Date.parse("2026-12-30T07:00:00+09:00");
const n = await seedSample(store, catalog, now);

// 앱이 보내는 길을 그대로 시험: 정상 1건(알레르기·성별을 끼워 보내도 버려지는지), 이상한 값
const post = (b) => events.POST(new Request("http://x/api/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }));
const ok = await post({ device: "demo-api-1", kind: "plan", age: "20대", gender: "여성", mealBudget: 4500, recipes: ["R01"], have: ["egg"], allergies: ["달걀"] });
const bad = await post({ device: "x", kind: "plan", recipes: ["<script>"] });
console.log(`예시 기록 ${n}건 넣음 · API 정상 요청 ${ok.status} · 이상한 요청 ${bad.status}`);
const saved = (await store.eventsSince(0)).find((e) => e.device === "demo-api-1");
console.log("API로 저장된 칸:", Object.keys(saved).join(", "), "(알레르기·성별 칸 없음)");

const p = await runDaily({ store, catalog: () => catalog, now });
console.log(`\n=== ${p.day} 분석 결과 (문장: ${p.source}) — 예시 데이터 ===`);
for (const m of p.messages) console.log(`• ${m.text}\n    └ ${m.basis}`);
console.log(`\n숨긴 연령대 묶음(5명 미만): ${p.stats.hidden.budgetGroups}개`);
console.log("\n앱이 받는 응답(/api/insights):", JSON.stringify(await (await insights.GET()).json()).slice(0, 300), "…");
