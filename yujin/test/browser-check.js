// 실행: node yujin/test/browser-check.js [캡처를 저장할 폴더]
// Chrome을 화면 없이 띄워 시연 순서를 실제로 누른다. 추가 설치가 필요 없다.
const { spawn } = require("child_process"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.join(__dirname, "../mvp"), OUT = process.argv[2];
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(fs.existsSync);
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = http.createServer((q, s) => { const f = path.join(ROOT, q.url === "/" ? "index.html" : decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { "content-type": (TYPES[path.extname(f)] || "application/octet-stream") + "; charset=utf-8" }); s.end(e ? "" : b); }); });

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}/`, running = [];
  const kill = setTimeout(() => { console.error("시간 초과"); running.forEach((c) => c.kill()); process.exit(2); }, 40000);
  async function open() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mwohae-"));
    const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    running.push(chrome);
    return new Promise((r) => { let b = ""; chrome.stderr.on("data", (d) => { b += d; const m = b.match(/ws:\/\/([^/]+)\//); if (m) r(m[1]); }); });
  }
  const results = [], ok = (w, name, pass, more = "") => results.push([w, name, !!pass, more]);

  async function session(w) {
    const base = await open(), t = (await (await fetch(`http://${base}/json/list`)).json()).find((x) => x.type === "page");
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let id = 0; const wait = {}, errors = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data);
      if (m.id) wait[m.id](m); else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push(m.params.entry.text);
      else if (m.method === "Network.responseReceived" && m.params.response.status >= 400) errors.push(m.params.response.status + " " + m.params.response.url); };
    const send = (method, params = {}) => new Promise((r, no) => { const n = ++id, late = setTimeout(() => no(new Error(`5초 넘게 응답 없음: ${method} ${JSON.stringify(params).slice(0, 80)}`)), 5000); wait[n] = (m) => { clearTimeout(late); r(m); }; ws.send(JSON.stringify({ id: n, method, params })); });
    const js = async (x) => { const m = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception.description); return m.result.result.value; };
    const click = async (sel) => { const p = await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (!p) throw new Error("없음 " + sel); for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", clickCount: 1 }); await sleep(60); };
    const shot = async (n) => { if (!OUT || w !== 390) return; fs.mkdirSync(OUT, { recursive: true }); const m = await send("Page.captureScreenshot", { captureBeyondViewport: true, clip: await js("({x:0,y:0,width:innerWidth,height:document.documentElement.scrollHeight,scale:1})") }); fs.writeFileSync(path.join(OUT, n + ".png"), Buffer.from(m.result.data, "base64")); };
    const fits = async (name) => ok(w, name + " 가로 넘침 없음", await js("document.documentElement.scrollWidth<=innerWidth"));
    const total = () => js(`Number(document.querySelector("#total").textContent.replace(/\\D/g,""))`), h1 = () => js(`document.querySelector("h1").textContent`);
    for (const d of ["Page", "Runtime", "Log", "Network"]) await send(d + ".enable");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 844, deviceScaleFactor: 2, mobile: true });
    await send("Page.navigate", { url }); for (let i = 0; i < 50 && !(await js(`!!document.querySelector("#make")`)); i++) await sleep(100);

    ok(w, "샘플 데이터 배지 표시", (await js(`document.querySelector(".badge").textContent`)) === "테스트용 샘플 데이터");
    await click("#make"); ok(w, "빈 입력이면 빠진 항목 안내", (await js(`document.querySelector(".notice").textContent`)).includes("먹을 때, 예산"));
    await click("#demo"); await fits("조건 화면"); await shot("1-input");
    await click("#make"); const a = await total(), m1 = await js(`[...document.querySelectorAll("[data-recipe]")].map(e=>e.dataset.recipe)`);
    ok(w, "예시 조건 → 3끼, 예산 이하", m1.length === 3 && a <= 20000, `${a}원`); await fits("식단 화면");
    ok(w, "달걀 메뉴 없음", !m1.some((x) => ["R09", "R10"].includes(x)));
    await js(`document.querySelectorAll("details").forEach(d=>d.open=true)`); await fits("레시피 펼친 화면"); await js(`document.querySelectorAll("details").forEach(d=>d.open=false)`); await shot("2-plan");
    await click(".swap"); const m2 = await js(`[...document.querySelectorAll("[data-recipe]")].map(e=>e.dataset.recipe)`);
    ok(w, "한 끼만 바뀜", m2[0] !== m1[0] && m2[1] === m1[1] && m2[2] === m1[2]);
    await click("#shop"); await fits("장보기 화면"); await shot("3-shop");
    await click(".buy"); ok(w, "샀어요 → 쓴 돈 반영", !(await js(`document.body.textContent`)).includes("쓴 돈 0원"));
    const gone = await js(`document.querySelector(".gone").closest("li").dataset.item`); await click(".gone");
    ok(w, "없어요 → 품목이 빠지고 까닭 안내", (await js(`!document.querySelector('[data-item="${gone}"]')&&/없어서/.test(document.querySelector(".notice").textContent)`)) && (await total()) <= 20000); await shot("4-soldout");
    const before = await total(); await click(".dear"); await fits("가격 입력"); await js(`(()=>{const e=document.querySelector("#real");e.value=9000;document.querySelector(".price-form").requestSubmit()})()`); await sleep(80);
    ok(w, "비싸요 → 다시 계산", /9,000원이라서/.test(await js(`document.querySelector(".notice").textContent`)) && (await total()) <= 20000, `${before}원 → ${await total()}원`); await shot("5-price"); await fits("재구성 화면");
    for (let i = 0; i < 12 && (await js(`!!document.querySelector(".buy")`)); i++) await click(".buy");
    ok(w, "모두 사면 마침 안내", (await h1()) === "장보기를 마쳤습니다"); await shot("6-done");
    await click("#menu"); ok(w, "막다른 화면 없음", await js(`!!document.querySelector("#shop")`));
    ok(w, "콘솔 오류·404 0건", !errors.length, errors.join(" / ")); ws.close();
  }
  try { await Promise.all([390, 375, 320].map((w) => session(w).catch((e) => ok(w, "시험 중단", false, e.message)))); }
  finally { clearTimeout(kill); running.forEach((c) => c.kill()); server.close(); }
  for (const [w, n, p, m] of results.sort((a, b) => b[0] - a[0])) console.log(`| ${w}px | ${n} | ${p ? "통과" : "실패"} | ${m} |`);
  const bad = results.filter((r) => !r[2]).length; console.log(`\n${results.length}개 중 실패 ${bad}개`); process.exit(bad ? 1 : 0);
})();
