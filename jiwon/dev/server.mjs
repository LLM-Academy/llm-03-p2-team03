// 사용자처럼 시험해 보기: 앱(yujin/mvp) + 통계 서버(/api)를 내 컴퓨터에서 함께 켠다.
// 실행: node dev/server.mjs   → 앱 http://localhost:8787/mobile/   관리 화면 http://localhost:8787/dev
// 기록은 jiwon/.local/test.sqlite 에만 남는다. 인터넷으로 보내지 않는다. Gemini도 부르지 않는다.
import http from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join, extname, normalize } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, "../../yujin/mvp"), DATA = resolve(here, "../.local"), PORT = Number(process.env.PORT) || 8787;
await mkdir(DATA, { recursive: true });
process.env.MWOHAE_SQLITE = join(DATA, "test.sqlite");
process.env.MWOHAE_APP_DIR = APP;
delete process.env.MWOHAE_AI; // 시험에서는 정해 둔 문장만

const { makeStore } = await import("../lib/store.js");
const { loadCatalog } = await import("../lib/catalog.js");
const { runDaily } = await import("../lib/daily.js");
const { kstDay } = await import("../lib/stats.js");
const { seedSample } = await import("./seed.mjs");
const events = await import("../api/events.js");
const insights = await import("../api/insights.js");
const store = await makeStore(); await store.init();
const catalog = await loadCatalog();
const { DatabaseSync } = await import("node:sqlite");
const raw = new DatabaseSync(process.env.MWOHAE_SQLITE);

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff": "font/woff", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const DAY = 864e5;

// 앱이 /api를 부르도록 표시만 하나 넣는다 (배포에서는 https라서 저절로 켜진다)
const LIVE_TAG = '<script>window.MWOHAE_LIVE = true;</script>\n<script src="./mwohae-stats.js"></script>';

async function toNode(res, r) {
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}

function devPage(msg = "") {
  const mine = raw.prepare("SELECT at, device, kind, age, meal_budget, recipes, have FROM events WHERE device NOT LIKE 'demo-%' ORDER BY id DESC LIMIT 30").all();
  const demoCount = raw.prepare("SELECT count(*) n FROM events WHERE device LIKE 'demo-%'").get().n;
  const last = raw.prepare("SELECT payload FROM insights ORDER BY day DESC LIMIT 1").get();
  const p = last && JSON.parse(last.payload), runs = raw.prepare("SELECT at, ok, source, ai_error, error, count FROM runs ORDER BY id DESC LIMIT 5").all();
  const names = (ids, m) => JSON.parse(ids).map((id) => m.get(id) || id).join(", ");
  const when = (t) => new Date(t).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
  const kind = { plan: "식단 짬", fav: "하트 켬", unfav: "하트 끔" };
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>통계 시험 관리</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:900px;margin:0 auto;padding:16px;background:#fdf6ea;color:#3d2b1f}h1{font-size:22px}h2{font-size:17px;margin-top:28px}
button{font:inherit;padding:10px 14px;margin:4px 6px 4px 0;border:2px solid #3d2b1f;border-radius:12px;background:#fff;cursor:pointer}button.main{background:#f7cf62}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #e3d5c0;padding:6px;text-align:left;vertical-align:top}.card{background:#fff;border:2px solid #3d2b1f;border-radius:14px;padding:10px 14px;margin:8px 0}.card small{display:block;color:#7a6656}
.msg{background:#e8f3e1;padding:8px 12px;border-radius:10px}.hint{color:#7a6656;font-size:13px}a{color:#2b6a8a}</style></head><body>
<h1>뭐해먹장 통계 시험 관리 (내 컴퓨터 전용)</h1>
${msg ? `<p class="msg">${esc(msg)}</p>` : ""}
<p><a href="/mobile/" target="_blank">앱 열기 →</a> <span class="hint">휴대폰처럼 보려면 브라우저 개발자 도구(F12)에서 휴대폰 화면으로 바꾸세요.</span></p>
<form method="post" action="/dev/run"><button class="main">지금 분석 돌리기</button><span class="hint">내일 아침 6시라고 치고 돌립니다. 그래서 오늘 한 것이 "어제"로 셉니다.</span></form>
<form method="post" action="/dev/seed"><button>예시 사용자 60명 넣기</button><span class="hint">지금 ${demoCount}건. 나이대 평균은 5명, 순위는 2명이 넘어야 보여서, 혼자 시험하면 문장이 거의 안 나옵니다.</span></form>
<form method="post" action="/dev/clear" onsubmit="return confirm('시험 기록을 모두 지울까요?')"><button>시험 기록 모두 지우기</button></form>

<h2>앱 첫 화면에 보이는 소식 ${p ? `(${esc(p.day)} 분석, ${esc(p.source)})` : ""}</h2>
${p ? p.messages.map((m) => `<div class="card">${esc(m.text)}<small>${esc(m.basis)}${m.kind === "budget" ? " · 이 나이대를 고른 사람에게만 보임" : ""}</small></div>`).join("") || "<p>문장 없음 (기준 인원을 못 넘음)</p>" : "<p>아직 분석하지 않았습니다.</p>"}
<p class="hint">분석을 돌린 뒤 앱 탭을 새로 고침해야 첫 화면 카드가 바뀝니다.</p>

<h2>내가 보낸 기록 (최근 30건)</h2>
${mine.length ? `<table><tr><th>언제</th><th>무엇</th><th>나이대</th><th>한 끼 예산</th><th>메뉴</th><th>집에 있는 재료</th><th>기기 번호</th></tr>${mine.map((e) => `<tr><td>${esc(when(e.at))}</td><td>${kind[e.kind]}</td><td>${esc(e.age || "-")}</td><td>${e.meal_budget ? e.meal_budget.toLocaleString() + "원" : "-"}</td><td>${esc(names(e.recipes, catalog.recipes))}</td><td>${esc(names(e.have, catalog.ingredients) || "-")}</td><td><small>${esc(e.device.slice(0, 8))}…</small></td></tr>`).join("")}</table>`
    : `<p>아직 없습니다. 앱에서 나이대 질문의 <b>익명 통계에 보태기</b>를 켜고 식단을 짜 보세요. "예시로 보기"로 짠 식단은 보내지 않습니다.</p>`}
<p class="hint">이 표에 알레르기·이름·위치 칸이 없는 것이 정상입니다.</p>

<h2>분석 실행 기록</h2>
${runs.length ? `<table><tr><th>언제</th><th>결과</th><th>문장</th><th>까닭</th></tr>${runs.map((r) => `<tr><td>${esc(when(r.at))}</td><td>${r.ok ? "성공" : "실패"}</td><td>${r.count ?? "-"} (${esc(r.source || "-")})</td><td>${esc(r.error?.split("\n")[0] || r.ai_error || "")}</td></tr>`).join("")}</table>` : "<p>없음</p>"}
</body></html>`;
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`), path = decodeURIComponent(url.pathname);
    const body = req.method === "POST" ? await new Promise((ok) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => ok(b)); }) : null;
    if (path === "/api/events" && req.method === "POST") return toNode(res, await events.POST(new Request(url, { method: "POST", headers: req.headers, body })));
    if (path === "/api/insights") return toNode(res, await insights.GET());
    if (path === "/dev" || path === "/dev/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(devPage(url.searchParams.get("m") || "")); }
    if (path.startsWith("/dev/") && req.method === "POST") {
      let m = "";
      if (path === "/dev/run") { const p = await runDaily({ store, catalog: async () => catalog, now: Date.now() + DAY }); m = `${kstDay(Date.now() + DAY)} 아침 분석을 돌렸습니다. 문장 ${p.messages.length}개.`; }
      if (path === "/dev/seed") { raw.exec("DELETE FROM events WHERE device LIKE 'demo-%'"); m = `예시 기록 ${await seedSample(store, catalog, Date.now() + DAY - 23 * 3600e3)}건을 넣었습니다.`; }
      if (path === "/dev/clear") { raw.exec("DELETE FROM events; DELETE FROM insights; DELETE FROM runs;"); m = "시험 기록을 모두 지웠습니다."; }
      res.writeHead(303, { location: "/dev?m=" + encodeURIComponent(m) }); return res.end();
    }
    if (path === "/") { res.writeHead(302, { location: "/mobile/" }); return res.end(); }
    // 앱 파일
    let file = normalize(join(APP, path.endsWith("/") ? path + "index.html" : path));
    if (!file.startsWith(APP)) { res.writeHead(403); return res.end(); }
    let data = await readFile(file).catch(() => null);
    if (!data) { res.writeHead(404); return res.end(); }
    if (file.endsWith(join("mobile", "index.html"))) data = Buffer.from(data.toString("utf8").replace('<script src="./mwohae-stats.js"></script>', LIVE_TAG));
    res.writeHead(200, { "content-type": (TYPES[extname(file)] || "application/octet-stream") + "; charset=utf-8", "cache-control": "no-cache" });
    res.end(data);
  } catch (e) { console.error(e); res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }); res.end(String(e.message)); }
}).listen(PORT, () => {
  console.log(`앱:        http://localhost:${PORT}/mobile/`);
  console.log(`관리 화면: http://localhost:${PORT}/dev`);
  console.log("끌 때는 이 창에서 Ctrl+C");
});
